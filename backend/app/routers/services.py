from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response, status

from app.models.service import ServiceListing, Skill
from app.routers.profiles import CurrentProfileId
from app.schemas.service import ServiceCreate, ServiceRead, ServiceUpdate, SkillRead
from app.services.profiles import ProfileNotFound
from app.services.service_repository import ServiceNotFound, ServiceOwnershipError
from app.services.services import ServiceListingService, SkillNotFound

router = APIRouter(tags=["Services"])


def get_listing_service(request: Request) -> ServiceListingService:
    return request.app.state.listing_service


ListingServiceDep = Annotated[ServiceListingService, Depends(get_listing_service)]
PositiveId = Annotated[int, Path(gt=0)]


@router.get("/skills", response_model=list[SkillRead])
def list_skills(service: ListingServiceDep) -> tuple[Skill, ...]:
    return service.list_skills()


@router.get("/users/{id}/services", response_model=list[ServiceRead])
def list_user_services(id: PositiveId, service: ListingServiceDep) -> list[ServiceListing]:
    try:
        return service.list_for_user(id)
    except ProfileNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found") from error


@router.post("/services", response_model=ServiceRead, status_code=status.HTTP_201_CREATED)
def create_service(
    data: ServiceCreate, user_id: CurrentProfileId, service: ListingServiceDep
) -> ServiceListing:
    try:
        return service.create(user_id, data)
    except ProfileNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found") from error
    except SkillNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Skill not found") from error


@router.patch("/services/{id}", response_model=ServiceRead)
def update_service(
    id: PositiveId, data: ServiceUpdate, user_id: CurrentProfileId, service: ListingServiceDep
) -> ServiceListing:
    try:
        return service.update(user_id, id, data)
    except SkillNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Skill not found") from error
    except ServiceNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Service not found") from error
    except ServiceOwnershipError as error:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Service belongs to another user") from error


@router.delete("/services/{id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def delete_service(id: PositiveId, user_id: CurrentProfileId, service: ListingServiceDep) -> None:
    try:
        service.delete(user_id, id)
    except ServiceNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Service not found") from error
    except ServiceOwnershipError as error:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Service belongs to another user") from error
