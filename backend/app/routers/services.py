from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response, status
from pydantic import BaseModel, ConfigDict, StrictBool

from app.models.service import Category, City, ServiceListing
from app.routers.profiles import CurrentProfileId
from app.schemas.service import CategoryRead, CityRead, ServiceCreate, ServiceRead, ServiceUpdate, SkillRead
from app.services.profiles import ProfileNotFound
from app.services.service_repository import ServiceNotFound, ServiceOwnershipError
from app.services.services import ServiceListingService, SkillNotFound

router = APIRouter(tags=["Services"])


def get_listing_service(request: Request) -> ServiceListingService:
    return request.app.state.listing_service


ListingServiceDep = Annotated[ServiceListingService, Depends(get_listing_service)]
PositiveId = Annotated[int, Path(gt=0, lt=2**63)]


class AvailabilityUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: StrictBool


@router.get("/skills", response_model=list[SkillRead], response_model_exclude_none=True)
def list_skills(service: ListingServiceDep, category_id: Annotated[int | None, Query(gt=0, lt=2**63)] = None,
                include_category: bool = False) -> list[SkillRead]:
    return [SkillRead(id=skill.id, name=skill.name, category_id=skill.category_id if include_category else None)
            for skill in service.list_skills() if category_id is None or skill.category_id == category_id]


@router.get("/categories", response_model=list[CategoryRead])
def list_categories(service: ListingServiceDep) -> tuple[Category, ...]:
    return service.list_categories()


@router.get("/cities", response_model=list[CityRead])
def list_cities(service: ListingServiceDep) -> tuple[City, ...]:
    return service.list_cities()


@router.get("/users/me/services", response_model=list[ServiceRead], response_model_exclude_none=True)
def list_my_services(user_id: CurrentProfileId, service: ListingServiceDep) -> list[ServiceListing]:
    return service.list_mine(user_id)


@router.get("/users/{id}/services", response_model=list[ServiceRead], response_model_exclude_none=True)
def list_user_services(id: PositiveId, service: ListingServiceDep) -> list[ServiceListing]:
    try:
        return service.list_for_user(id)
    except ProfileNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found") from error


@router.post("/services", response_model=ServiceRead, status_code=status.HTTP_201_CREATED, response_model_exclude_none=True)
def create_service(
    data: ServiceCreate, user_id: CurrentProfileId, service: ListingServiceDep
) -> ServiceListing:
    try:
        return service.create(user_id, data)
    except ProfileNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found") from error
    except SkillNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Skill not found") from error


@router.patch("/services/{id}", response_model=ServiceRead, response_model_exclude_none=True)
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


@router.patch("/services/{id}/availability", response_model=ServiceRead, response_model_exclude_none=True)
def update_availability(id: PositiveId, data: AvailabilityUpdate, user_id: CurrentProfileId,
                        service: ListingServiceDep) -> ServiceListing:
    try:
        return service.set_availability(user_id, id, data.active)
    except ServiceNotFound as error:
        raise HTTPException(404, "Service not found") from error
    except ServiceOwnershipError as error:
        raise HTTPException(403, "Service belongs to another user") from error
