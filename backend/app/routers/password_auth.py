from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, SecretStr, field_validator

from app.routers.email_code_auth import CodeConfirmation, CodeRequest, Mailbox, get_auth
from app.schemas.input import validate_text
from app.schemas.profile import Email, Name
from app.services.email_code_auth import CodeRateLimited


class PrivateAuthRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def validate(request: Request) -> Response:
            try:
                return await handler(request)
            except RequestValidationError:
                raise HTTPException(422, "Invalid email, password or code") from None

        return validate


router = APIRouter(prefix="/auth/password", tags=["Password authentication"], route_class=PrivateAuthRoute)


class PasswordLogin(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    email: Email
    password: SecretStr

    @field_validator("password")
    @classmethod
    def password_size(cls, password: SecretStr) -> SecretStr:
        value = password.get_secret_value()
        if not 1 <= len(value) <= 128:
            raise ValueError("Invalid password length")
        validate_text(value)
        return password


def strong_password(password: SecretStr) -> SecretStr:
    value = password.get_secret_value()
    if not 8 <= len(value) <= 128 or not any(c.isupper() for c in value) or not any(c in "0123456789" for c in value):
        raise ValueError("Use at least eight characters, one uppercase letter and one digit")
    validate_text(value)
    return password


class PasswordRegistration(PasswordLogin):
    name: Name
    _strong_password = field_validator("password")(strong_password)


class PasswordReset(CodeConfirmation):
    password: SecretStr
    _strong_password = field_validator("password")(strong_password)


def client_address(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.post("/register", status_code=202)
def register(data: PasswordRegistration, request: Request):
    if not Mailbox.fullmatch(data.email):
        raise HTTPException(400, "Invalid email address")
    try:
        challenge = get_auth(request).request(
            data.email, data.name, client_address(request), password=data.password.get_secret_value()
        )
    except CodeRateLimited:
        raise HTTPException(429, "Try again later") from None
    return {"challenge_id": challenge}


@router.post("/login")
def login(data: PasswordLogin, request: Request, response: Response):
    try:
        token = get_auth(request).login(data.email, data.password.get_secret_value(), client_address(request))
    except CodeRateLimited:
        raise HTTPException(429, "Try again later") from None
    if token is None:
        raise HTTPException(401, "Invalid email or password")
    response.headers["Cache-Control"] = "no-store"
    return {"access_token": token, "token_type": "bearer"}


@router.post("/reset/request", status_code=202)
def request_reset(data: CodeRequest, request: Request):
    if not Mailbox.fullmatch(data.email):
        raise HTTPException(400, "Invalid email address")
    try:
        challenge = get_auth(request).request(data.email, None, client_address(request), reset=True)
    except CodeRateLimited:
        raise HTTPException(429, "Try again later") from None
    return {"challenge_id": challenge}


@router.post("/reset/confirm", status_code=204, response_class=Response)
def confirm_reset(data: PasswordReset, request: Request) -> Response:
    if not get_auth(request).reset_password(data.challenge_id, data.code, data.password.get_secret_value()):
        raise HTTPException(400, "Invalid or expired code")
    return Response(status_code=204)
