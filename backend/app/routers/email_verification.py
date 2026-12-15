import re

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, SecretStr

from app.schemas.profile import Email
from app.services.email_verification import EmailVerificationService, VerificationUnavailable

router = APIRouter(prefix="/auth/email-verification", tags=["Email verification"])


class VerificationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: Email


class VerificationConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    token: SecretStr


def get_verification(request: Request) -> EmailVerificationService:
    service = request.app.state.email_verification
    if service is None:
        raise HTTPException(503, "Email verification unavailable")
    return service


@router.post("/request", status_code=202)
def request_verification(data: VerificationRequest, request: Request, tasks: BackgroundTasks) -> dict:
    tasks.add_task(get_verification(request).request, data.email)
    return {"detail": "If eligible, the address will receive a verification email"}


@router.post("/confirm", status_code=204)
def confirm_verification(data: VerificationConfirmation, request: Request) -> Response:
    token = data.token.get_secret_value()
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise HTTPException(400, "Invalid or expired verification token")
    try:
        verified = get_verification(request).confirm(token)
    except VerificationUnavailable as error:
        raise HTTPException(503, "Email verification unavailable") from error
    if not verified:
        raise HTTPException(400, "Invalid or expired verification token")
    return Response(status_code=204)
