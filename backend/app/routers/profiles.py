from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Request, status

from app.routers.email_code_auth import bearer_token, get_auth
from app.models.profile import Profile
from app.schemas.profile import PrivateProfile, ProfileCreate, ProfileUpdate, PublicProfile
from app.services.profile_repository import EmailAlreadyExists
from app.services.profiles import ProfileNotFound, ProfileService

router = APIRouter(prefix="/users", tags=["Profiles"])


def get_profile_service(request: Request) -> ProfileService:
    return request.app.state.profile_service


def get_current_profile_id(
    request: Request,
    actor: Annotated[str | None, Header(alias="X-Local-Demo-User")] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> int:
    if request.app.state.email_code_mode:
        token = bearer_token(authorization)
        user_id = get_auth(request).session(token)
        if user_id is None:
            raise HTTPException(401, "Invalid session")
        return user_id
    resolve_demo_profile_id = request.app.state.resolve_demo_profile_id
    if (
        resolve_demo_profile_id is None
        or request.client is None
        or request.client.host not in {"127.0.0.1", "::1"}
    ):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Authentication required")
    if request.app.state.allow_demo_actor_override and actor is not None:
        if len(actor) > 19 or not actor.isascii() or not actor.isdecimal() or not 0 < int(actor) < 2**63:
            raise HTTPException(401, "Invalid local demo user")
        try:
            return get_profile_service(request).get(int(actor)).id
        except ProfileNotFound as error:
            raise HTTPException(401, "Invalid local demo user") from error
    return resolve_demo_profile_id()


ProfileServiceDep = Annotated[ProfileService, Depends(get_profile_service)]
CurrentProfileId = Annotated[int, Depends(get_current_profile_id)]


@router.post("", response_model=PrivateProfile, status_code=status.HTTP_201_CREATED)
def create_profile(data: ProfileCreate, service: ProfileServiceDep, request: Request) -> Profile:
    if request.app.state.email_code_mode:
        raise HTTPException(403, "Use email code registration")
    try:
        return service.create(data)
    except EmailAlreadyExists as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use") from error


@router.get("/me", response_model=PrivateProfile)
def get_my_profile(profile_id: CurrentProfileId, service: ProfileServiceDep) -> Profile:
    return _get_profile(profile_id, service)


@router.patch("/me", response_model=PrivateProfile)
def update_my_profile(
    data: ProfileUpdate, profile_id: CurrentProfileId, service: ProfileServiceDep
) -> Profile:
    try:
        return service.update(profile_id, data)
    except ProfileNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found") from error


@router.get("/{id}", response_model=PublicProfile)
def get_public_profile(id: Annotated[int, Path(gt=0)], service: ProfileServiceDep) -> Profile:
    if id >= 2**63:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found")
    return _get_profile(id, service)


def _get_profile(profile_id: int, service: ProfileService) -> Profile:
    try:
        return service.get(profile_id)
    except ProfileNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found") from error
