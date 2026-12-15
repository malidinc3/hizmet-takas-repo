from typing import Annotated

from fastapi import APIRouter, Query

from app.models.service import ServiceListing, ServiceType
from app.routers.services import ListingServiceDep
from app.schemas.service import ServiceRead

router = APIRouter(tags=["Search"])


@router.get("/search", response_model=list[ServiceRead])
def search_services(
    service: ListingServiceDep,
    q: Annotated[str, Query(max_length=100)] = "",
    kind: Annotated[ServiceType | None, Query(alias="type")] = None,
    limit: Annotated[int | None, Query(ge=1, le=100)] = None,
    offset: Annotated[int, Query(ge=0, le=2**31 - 1)] = 0,
) -> list[ServiceListing]:
    return service.search(q, kind, limit=limit, offset=offset)
