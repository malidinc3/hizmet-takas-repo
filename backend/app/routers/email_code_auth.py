import re
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from app.schemas.profile import Email, Name
from app.services.email_code_auth import CodeRateLimited, EmailCodeAuth, RegistrationConflict

router = APIRouter(prefix="/auth/email-code", tags=["Email code authentication"])
Mailbox = re.compile(r"[A-Za-z0-9_+.'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+", re.ASCII)


class CodeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: Email
    name: Name | None = None


class CodeConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    challenge_id: UUID
    code: Annotated[str, StringConstraints(strict=True, pattern=r"^[0-9]{6}$")]


def get_auth(request: Request) -> EmailCodeAuth:
    auth = request.app.state.email_code_auth
    if auth is None:
        raise HTTPException(503, "Email sender unavailable")
    return auth


def bearer_token(authorization: str | None) -> str:
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() == "bearer" and re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
            return token
    raise HTTPException(401, "Invalid session")


@router.get("/status")
def email_code_status(request: Request) -> dict[str, bool]:
    return {"available": request.app.state.email_code_auth is not None}


@router.post("/request", status_code=202)
def request_code(data: CodeRequest, request: Request) -> dict[str, UUID]:
    auth = get_auth(request)
    if not Mailbox.fullmatch(data.email):
        raise HTTPException(400, "Invalid email address")
    try:
        challenge = auth.request(data.email, data.name, request.client.host if request.client else "unknown")
    except CodeRateLimited:
        raise HTTPException(429, "Try again later") from None
    return {"challenge_id": challenge}


@router.post("/confirm")
def confirm_code(data: CodeConfirmation, request: Request, response: Response) -> dict[str, str]:
    token = get_auth(request).confirm(data.challenge_id, data.code)
    if token is RegistrationConflict.EMAIL_ALREADY_REGISTERED:
        raise HTTPException(409, {"code": token.value}, headers={"Cache-Control": "no-store"})
    if token is None:
        raise HTTPException(400, "Invalid or expired code")
    response.headers["Cache-Control"] = "no-store"
    return {"access_token": token, "token_type": "bearer"}


@router.post("/logout", status_code=204, response_class=Response)
def logout(request: Request, authorization: Annotated[str | None, Header()] = None) -> Response:
    get_auth(request).session(bearer_token(authorization), revoke=True)
    return Response(status_code=204)
