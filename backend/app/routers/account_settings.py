from contextlib import contextmanager
from hashlib import sha256
from hmac import compare_digest
from secrets import randbelow
from typing import Annotated
from uuid import uuid4

import psycopg
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, SecretStr, StrictBool, StringConstraints, field_validator

from app.routers.communication import service
from app.routers.email_code_auth import CodeConfirmation, Mailbox, bearer_token, get_auth
from app.routers.password_auth import PrivateAuthRoute, client_address, strong_password
from app.routers.profiles import CurrentProfileId
from app.routers.profile_details import details
from app.schemas.profile import Email
from app.services.email_code_auth import CodeRateLimited
from app.services.passwords import hash_password, verify_password

router = APIRouter(prefix="/users/me", tags=["Account settings"], route_class=PrivateAuthRoute)


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: StrictBool
    exchange_pending: StrictBool
    exchange_status: StrictBool
    review_received: StrictBool


class SettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    show_location: StrictBool | None = None
    notifications: Preferences | None = None


def read_settings(connection, actor):
    row = connection.execute(
        """SELECT u.email_verified_at IS NOT NULL AS verified, p.show_location,
                  p.notify_message, p.notify_offer, p.notify_status, p.notify_review,
                  EXISTS (SELECT 1 FROM public.user_credentials WHERE user_id = u.id) AS has_password
           FROM public.users u LEFT JOIN public.profile_details p ON p.user_id = u.id WHERE u.id = %s""",
        (actor,),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Account unavailable")
    return {
        "email_verified": row["verified"], "has_password": row["has_password"],
        "show_location": row["show_location"] is not False,
        "notifications": {
            "message": row["notify_message"] is not False,
            "exchange_pending": row["notify_offer"] is not False,
            "exchange_status": row["notify_status"] is not False,
            "review_received": row["notify_review"] is not False,
        },
    }


@router.get("/settings")
def settings(actor: CurrentProfileId, request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with service(request).connection() as connection:
        return read_settings(connection, actor)


@router.patch("/settings")
def update_settings(data: SettingsUpdate, actor: CurrentProfileId, request: Request):
    if not data.model_fields_set or any(getattr(data, key) is None for key in data.model_fields_set):
        raise HTTPException(422, "Provide non-null preferences")
    with service(request).connection() as connection:
        if data.show_location is not None:
            connection.execute(
                """INSERT INTO public.profile_details(user_id, show_location) VALUES (%s,%s)
                   ON CONFLICT (user_id) DO UPDATE SET show_location = EXCLUDED.show_location""",
                (actor, data.show_location),
            )
        prefs = data.notifications
        if prefs:
            connection.execute(
                """INSERT INTO public.profile_details(user_id, notify_message, notify_offer, notify_status, notify_review)
                   VALUES (%s,%s,%s,%s,%s) ON CONFLICT (user_id) DO UPDATE SET
                   notify_message = EXCLUDED.notify_message, notify_offer = EXCLUDED.notify_offer,
                   notify_status = EXCLUDED.notify_status, notify_review = EXCLUDED.notify_review""",
                (actor, prefs.message, prefs.exchange_pending, prefs.exchange_status, prefs.review_received),
            )
        return read_settings(connection, actor)


class Reauthenticate(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    current_password: SecretStr

    @field_validator("current_password")
    @classmethod
    def size(cls, value):
        if not 1 <= len(value.get_secret_value()) <= 128:
            raise ValueError("Invalid password")
        return value


class ChangePassword(Reauthenticate):
    password: SecretStr
    _validate = field_validator("password")(strong_password)


class CloseAccount(Reauthenticate):
    confirmed: StrictBool


class ChangeEmail(Reauthenticate):
    email: Email


class ConfirmEmail(CodeConfirmation):
    previous_code: Annotated[str, StringConstraints(strict=True, pattern=r"^[0-9]{6}$")]


@contextmanager
def authenticated(request, actor, password=None):
    if not request.app.state.email_code_mode:
        raise HTTPException(403, "Verified session required")
    auth = get_auth(request)
    token = bearer_token(request.headers.get("Authorization"))
    try:
        if password is not None:
            auth._allow_request(client_address(request), f"account:{actor}", login=True)
        with service(request).connection() as connection:
            user = connection.execute(
                """SELECT u.email, c.password_hash, s.id AS session_id FROM public.users u
                   JOIN public.user_credentials c ON c.user_id = u.id
                   JOIN public.auth_sessions s ON s.user_id = u.id
                   WHERE u.id = %s AND u.status = 'active' AND u.email_verified_at IS NOT NULL
                   AND s.token_hash = %s AND s.revoked_at IS NULL AND s.expires_at > now()
                   FOR UPDATE OF u, c, s""",
                (actor, sha256(token.encode()).hexdigest()),
            ).fetchone()
            if not user or (password is not None and not verify_password(password.get_secret_value(), user["password_hash"])):
                raise HTTPException(403, "Reauthentication failed")
            yield connection, user, auth
    except CodeRateLimited:
        raise HTTPException(429, "Try again later") from None


def revoke(connection, actor, email):
    connection.execute("DELETE FROM public.email_changes WHERE user_id = %s", (actor,))
    connection.execute("DELETE FROM public.email_login_codes WHERE email = %s", (email,))
    connection.execute("DELETE FROM public.email_verifications WHERE user_id = %s", (actor,))
    connection.execute("UPDATE public.auth_sessions SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL", (actor,))


@router.post("/close", status_code=204, response_class=Response)
def close_account(data: CloseAccount, actor: CurrentProfileId, request: Request):
    if not data.confirmed:
        raise HTTPException(422, "Explicit confirmation required")
    with authenticated(request, actor, data.current_password) as (connection, user, _):
        # Lock the listings first so a concurrent proposal cannot outlive the account.
        connection.execute(
            """UPDATE public.user_services SET archived_at = now(), updated_at = now()
               WHERE user_id = %s AND archived_at IS NULL""", (actor,),
        )
        if connection.execute(
            """SELECT 1 FROM public.exchange_states WHERE %s IN (sender_id, receiver_id)
               AND status IN ('pending', 'accepted') LIMIT 1""", (actor,),
        ).fetchone():
            raise HTTPException(409, "Resolve open exchanges first")
        assets = connection.execute(
            """DELETE FROM public.portfolio_assets WHERE portfolio_item_id IN
               (SELECT id FROM public.portfolio_items WHERE user_id = %s) RETURNING storage_key""", (actor,),
        ).fetchall()
        keys = [row["storage_key"] for row in assets]
        connection.execute("DELETE FROM public.portfolio_items WHERE user_id = %s", (actor,))
        profile = connection.execute(
            "DELETE FROM public.profile_details WHERE user_id = %s RETURNING avatar_key", (actor,),
        ).fetchone()
        if profile and profile["avatar_key"]:
            keys.append(profile["avatar_key"])
        if keys:
            details(request)._storage()
        revoke(connection, actor, user["email"])
        connection.execute("DELETE FROM public.user_credentials WHERE user_id = %s", (actor,))
        connection.execute("DELETE FROM public.user_roles WHERE user_id = %s", (actor,))
        # Keep the foreign key for historical messages, exchanges and reviews.
        connection.execute(
            """UPDATE public.users SET name = 'Kapalı hesap', bio = NULL, email = %s,
               email_verified_at = NULL, status = 'closed', updated_at = now() WHERE id = %s""",
            (f"closed-{uuid4().hex}@invalid", actor),
        )
    for key in keys:
        details(request)._cleanup(key)
    return Response(status_code=204)


@router.post("/password", status_code=204, response_class=Response)
def change_password(data: ChangePassword, actor: CurrentProfileId, request: Request):
    with authenticated(request, actor, data.current_password) as (connection, user, _):
        if data.password.get_secret_value() == data.current_password.get_secret_value():
            raise HTTPException(422, "Choose a different password")
        connection.execute(
            "UPDATE public.user_credentials SET password_hash = %s, password_updated_at = now() WHERE user_id = %s",
            (hash_password(data.password.get_secret_value()), actor),
        )
        revoke(connection, actor, user["email"])
    return Response(status_code=204)


@router.post("/email/request", status_code=202)
def request_email(data: ChangeEmail, actor: CurrentProfileId, request: Request):
    if not Mailbox.fullmatch(data.email):
        raise HTTPException(400, "Invalid email")
    challenge = uuid4()
    old_code, new_code = (f"{randbelow(1_000_000):06d}" for _ in range(2))
    with authenticated(request, actor, data.current_password) as (connection, user, auth):
        auth._allow_request(client_address(request), data.email)
        if connection.execute("SELECT 1 FROM public.users WHERE email = %s", (data.email,)).fetchone():
            raise HTTPException(409, "Email unavailable")
        issued = connection.execute(
            """INSERT INTO public.email_changes
               (user_id, session_id, challenge_id, previous_email, new_email, old_code_hash, new_code_hash)
               VALUES (%s,%s,%s,%s,%s,%s,%s)
               ON CONFLICT (user_id) DO UPDATE SET session_id = EXCLUDED.session_id,
               challenge_id = EXCLUDED.challenge_id, previous_email = EXCLUDED.previous_email,
               new_email = EXCLUDED.new_email, old_code_hash = EXCLUDED.old_code_hash,
               new_code_hash = EXCLUDED.new_code_hash, attempts = 0, issued_at = now()
               WHERE email_changes.issued_at <= now() - interval '60 seconds' RETURNING user_id""",
            (actor, user["session_id"], challenge, user["email"], data.email,
             auth._hash_code(challenge, "old:" + old_code), auth._hash_code(challenge, "new:" + new_code)),
        ).fetchone()
        if not issued:
            raise HTTPException(429, "Try again later")
    try:
        auth.mailer.send_code(user["email"], old_code)
        auth.mailer.send_code(data.email, new_code)
    except (OSError, ValueError):
        with service(request).connection() as connection:
            connection.execute("DELETE FROM public.email_changes WHERE challenge_id = %s", (challenge,))
        raise HTTPException(503, "Email unavailable") from None
    return {"challenge_id": challenge}


@router.post("/email/confirm", status_code=204, response_class=Response)
def confirm_email(data: ConfirmEmail, actor: CurrentProfileId, request: Request):
    with authenticated(request, actor) as (connection, user, auth):
        change = connection.execute(
            """SELECT * FROM public.email_changes WHERE user_id = %s AND challenge_id = %s AND session_id = %s
               AND previous_email = %s AND attempts < 5 AND issued_at > now() - interval '10 minutes' FOR UPDATE""",
            (actor, data.challenge_id, user["session_id"], user["email"]),
        ).fetchone()
        if not change:
            raise HTTPException(400, "Invalid or expired codes")
        old_ok = compare_digest(change["old_code_hash"], auth._hash_code(data.challenge_id, "old:" + data.previous_code))
        new_ok = compare_digest(change["new_code_hash"], auth._hash_code(data.challenge_id, "new:" + data.code))
        if old_ok and new_ok:
            try:
                connection.execute(
                    "UPDATE public.users SET email = %s, email_verified_at = now(), updated_at = now() WHERE id = %s",
                    (change["new_email"], actor),
                )
            except psycopg.errors.UniqueViolation:
                raise HTTPException(409, "Email unavailable") from None
            connection.execute("DELETE FROM public.email_login_codes WHERE email = %s", (change["new_email"],))
            revoke(connection, actor, user["email"])
            return Response(status_code=204)
        connection.execute("UPDATE public.email_changes SET attempts = attempts + 1 WHERE user_id = %s", (actor,))
    # Commit the failed attempt before returning an error.
    raise HTTPException(400, "Invalid or expired codes")
