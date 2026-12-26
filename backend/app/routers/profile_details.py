from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from app.routers.profiles import CurrentProfileId, ProfileServiceDep, _get_profile
from app.services.profile_details import AvatarMissing, DetailsUnavailable, IMAGE_TYPES, MAX_AVATAR_BYTES, ProfileDetails

router = APIRouter(tags=["Profile details"])
PositiveId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]
UserPath = Annotated[int, Path(gt=0, lt=2**63)]


class LocationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    city_id: PositiveId | None
    district_id: PositiveId | None = None


def details(request: Request) -> ProfileDetails:
    service = request.app.state.profile_details
    if service is None:
        raise DetailsUnavailable
    return service


def visible_details(request: Request, user_id: int, *, public: bool = False) -> dict:
    row = details(request).get(user_id)
    visible = not public or row.get("show_location", True)
    return {"city_id": row["city_id"] if visible else None, "district_id": row["district_id"] if visible else None,
            "avatar_url": f"/users/{user_id}/avatar" if row["avatar_key"] else None}


@router.get("/cities/{id}/districts")
def list_districts(id: UserPath, request: Request):
    return details(request).districts(id)


@router.get("/users/me/details")
def get_my_details(user_id: CurrentProfileId, request: Request):
    return visible_details(request, user_id)


@router.get("/users/{id}/details")
def get_public_details(id: UserPath, profiles: ProfileServiceDep, request: Request):
    _get_profile(id, profiles)
    return visible_details(request, id, public=True)


@router.patch("/users/me/location")
def update_location(data: LocationUpdate, user_id: CurrentProfileId, request: Request):
    details(request).update_location(user_id, data.city_id, data.district_id)
    return visible_details(request, user_id)


@router.put("/users/me/avatar", status_code=204, response_class=Response)
async def upload_avatar(user_id: CurrentProfileId, request: Request) -> Response:
    data, media_type = await image_body(request)
    await run_in_threadpool(details(request).replace_avatar, user_id, data, media_type)
    return Response(status_code=204)


async def image_body(request: Request) -> tuple[bytes, str]:
    media_type = request.headers.get("Content-Type", "").split(";", 1)[0].lower()
    if media_type not in IMAGE_TYPES:
        raise HTTPException(415, "Use PNG, JPEG or WebP")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_AVATAR_BYTES:
            raise HTTPException(413, "Image exceeds 3 MB")
        data.extend(chunk)
    valid = {
        "image/png": data.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/jpeg": data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"),
        "image/webp": data.startswith(b"RIFF") and data[8:12] == b"WEBP",
    }
    if not valid[media_type]:
        raise HTTPException(422, "Invalid image content")
    return bytes(data), media_type


@router.delete("/users/me/avatar", status_code=204, response_class=Response)
def delete_avatar(user_id: CurrentProfileId, request: Request) -> Response:
    details(request).delete_avatar(user_id)
    return Response(status_code=204)


@router.get("/users/{id}/avatar", response_class=Response)
def get_avatar(id: UserPath, request: Request) -> Response:
    try:
        image, media_type = details(request).avatar(id)
    except AvatarMissing:
        raise HTTPException(404, "Profile image not found") from None
    return Response(image, media_type=media_type, headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache"})
