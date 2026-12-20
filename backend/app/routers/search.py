from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.models.service import DeliveryMode, ExperienceLevel, SearchFilters, SearchSort, ServiceListing, ServiceType
from app.routers.services import ListingServiceDep
from app.schemas.input import UserText
from app.schemas.service import ServiceRead

router = APIRouter(tags=["Search"])


class SearchQuery(BaseModel):
    q: UserText = Field(default="", max_length=100)
    type: ServiceType | None = None
    category_id: int | None = Field(default=None, gt=0, lt=2**63)
    city_id: int | None = Field(default=None, gt=0, lt=2**63)
    district_id: int | None = Field(default=None, gt=0, lt=2**63)
    skill_ids: tuple[Annotated[int, Field(gt=0, lt=2**63)], ...] = Field(default=(), max_length=100)
    delivery_mode: DeliveryMode | None = None
    experience_level: ExperienceLevel | None = None
    min_rating: float | None = Field(default=None, ge=1, le=5)
    preferred_city_id: int | None = Field(default=None, gt=0, lt=2**63)
    sort: SearchSort = "oldest"
    limit: int = Field(default=100, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=10_000)


@router.get("/search", response_model=list[ServiceRead], response_model_exclude_none=True)
def search_services(
    service: ListingServiceDep,
    query: Annotated[SearchQuery, Query()],
) -> list[ServiceListing]:
    return service.search(query.q, query.type, SearchFilters(**query.model_dump(exclude={"q", "type"})))
