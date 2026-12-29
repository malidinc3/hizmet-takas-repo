from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response

from app.routers.profiles import CurrentProfileId, ProfileServiceDep
from app.schemas.exchange import ExchangeCreate, ExchangeRead, MatchResults, ReviewCreate, ReviewRead
from app.services.exchanges import ExchangeService, ExchangeStoreUnavailable
from app.services.profiles import ProfileNotFound

router = APIRouter(tags=["Exchanges"])
PositiveId = Annotated[int, Path(gt=0, lt=2**63)]


def get_exchange_service(request: Request) -> ExchangeService:
    if request.app.state.exchange_service is None:
        raise ExchangeStoreUnavailable
    return request.app.state.exchange_service


ExchangeDep = Annotated[ExchangeService, Depends(get_exchange_service)]


@router.post("/exchanges", status_code=201)
def create_exchange(data: ExchangeCreate, actor: CurrentProfileId, service: ExchangeDep) -> ExchangeRead:
    return service.create(actor, data)


@router.get("/exchanges")
def list_exchanges(actor: CurrentProfileId, service: ExchangeDep) -> list[ExchangeRead]:
    return service.list_for_user(actor)


@router.get("/exchanges/{id}")
def read_exchange(id: PositiveId, actor: CurrentProfileId, service: ExchangeDep) -> ExchangeRead:
    return service.get(actor, id)


@router.get("/exchanges/{id}/details")
def exchange_details(id: PositiveId, actor: CurrentProfileId, service: ExchangeDep):
    return service.details(actor, id)


@router.post("/exchanges/{id}/accept")
def accept_exchange(id: PositiveId, actor: CurrentProfileId, service: ExchangeDep) -> ExchangeRead:
    return service.act(actor, id, "accept")


@router.post("/exchanges/{id}/reject")
def reject_exchange(id: PositiveId, actor: CurrentProfileId, service: ExchangeDep) -> ExchangeRead:
    return service.act(actor, id, "reject")


@router.post("/exchanges/{id}/cancel")
def cancel_exchange(id: PositiveId, actor: CurrentProfileId, service: ExchangeDep) -> ExchangeRead:
    return service.act(actor, id, "cancel")


@router.post("/exchanges/{id}/complete")
def complete_exchange(id: PositiveId, actor: CurrentProfileId, service: ExchangeDep) -> ExchangeRead:
    return service.act(actor, id, "complete")


@router.post("/exchanges/{id}/reviews", status_code=201, tags=["Reviews"])
def create_review(
    id: PositiveId, data: ReviewCreate, actor: CurrentProfileId, service: ExchangeDep
) -> ReviewRead:
    return service.review(actor, id, data)


@router.get("/users/{id}/reviews", tags=["Reviews"])
def list_reviews(id: PositiveId, profiles: ProfileServiceDep, service: ExchangeDep) -> list[ReviewRead]:
    try:
        profiles.get(id)
    except ProfileNotFound as error:
        raise HTTPException(404, "Profile not found") from error
    return service.published_reviews(id)


@router.get("/matches", tags=["Matching"], response_model_exclude_none=True)
def list_matches(actor: CurrentProfileId, service: ExchangeDep, response: Response) -> MatchResults:
    diagnostics = {}
    matches = service.matches(actor, diagnostics=diagnostics)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Match-Status"] = "; ".join(f"{k}={v}" for k, v in diagnostics.items())
    return MatchResults(matches=matches)
