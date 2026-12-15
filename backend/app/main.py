import os
from collections.abc import Mapping
from functools import cache
from pathlib import Path

from dotenv import dotenv_values
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.routers.email_verification import router as email_verification_router
from app.routers.exchanges import router as exchanges_router
from app.routers.profiles import router as profiles_router
from app.routers.search import router as search_router
from app.routers.services import router as services_router
from app.services.postgres_listings import ListingStoreUnavailable, PostgresListingRepository
from app.services.email_verification import configured_verification
from app.services.exchanges import (
    ExchangeConflict, ExchangeForbidden, ExchangeNotFound, ExchangeService, ExchangeStoreUnavailable,
)
from app.services.postgres_profiles import PostgresProfileRepository, is_local_database
from app.services.profile_repository import (
    InMemoryProfileRepository,
    ProfileRepository,
    ProfileStoreUnavailable,
)
from app.services.profiles import ProfileService
from app.services.service_repository import InMemoryServiceRepository
from app.services.services import ServiceListingService
from app.services.skill_catalog import SkillCatalogUnavailable


def health() -> dict[str, str]:
    """Liveness only; does not check database connectivity."""
    return {"status": "ok"}


def create_app(
    database_url: str | None = None, *, verification_settings: Mapping[str, str | None] | None = None
) -> FastAPI:
    app = FastAPI(title="MIS 411 Service Exchange", version="0.1.0")
    app.state.email_verification = (
        configured_verification(database_url, verification_settings) if database_url and verification_settings
        else None
    )
    postgres_profiles = PostgresProfileRepository(database_url) if database_url else None
    repository: ProfileRepository = postgres_profiles or InMemoryProfileRepository()
    profile_service = ProfileService(repository)
    app.state.profile_service = profile_service
    listings = PostgresListingRepository(database_url) if database_url else InMemoryServiceRepository()
    app.state.listing_service = ServiceListingService(listings, profile_service)
    app.state.exchange_service = ExchangeService(database_url) if database_url else None

    async def exchange_error(request: Request, error: Exception) -> JSONResponse:
        code, detail = {
            ExchangeNotFound: (404, "Exchange not found"),
            ExchangeForbidden: (403, "Exchange action forbidden"),
            ExchangeConflict: (409, "Exchange rule or state conflict"),
            ExchangeStoreUnavailable: (503, "Exchange storage unavailable"),
        }[type(error)]
        return JSONResponse(status_code=code, content={"detail": detail})

    for error in (ExchangeNotFound, ExchangeForbidden, ExchangeConflict, ExchangeStoreUnavailable):
        app.add_exception_handler(error, exchange_error)

    @app.exception_handler(SkillCatalogUnavailable)
    async def catalog_unavailable(request: Request, error: SkillCatalogUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Skill catalog unavailable"})

    @app.exception_handler(ProfileStoreUnavailable)
    async def profiles_unavailable(request: Request, error: ProfileStoreUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Profile storage unavailable"})

    @app.exception_handler(ListingStoreUnavailable)
    async def listings_unavailable(request: Request, error: ListingStoreUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Listing storage unavailable"})

    app.state.resolve_demo_profile_id = None
    app.state.allow_demo_actor_override = False
    if os.getenv("PROFILE_DEMO_MODE") == "local" and (
        not database_url or is_local_database(database_url)
    ):
        demo_data = {
            "name": "Demo User",
            "email": "demo@example.test",
            "bio": "Local demo profile.",
        }
        if postgres_profiles is None:
            demo = repository.create(**demo_data)
            app.state.resolve_demo_profile_id = lambda: demo.id
        else:
            app.state.allow_demo_actor_override = os.getenv("PROFILE_DEMO_ACTORS") == "local"

            @cache
            def resolve_postgres_demo_id() -> int:
                return postgres_profiles.get_or_create_demo(**demo_data).id

            app.state.resolve_demo_profile_id = resolve_postgres_demo_id

    app.add_api_route("/health", health, methods=["GET"], tags=["Health"])
    app.include_router(profiles_router)
    app.include_router(services_router)
    app.include_router(search_router)
    app.include_router(exchanges_router)
    app.include_router(email_verification_router)
    return app


settings = dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
app = create_app(
    database_url=os.environ.get("DATABASE_URL", settings.get("DATABASE_URL")),
    verification_settings={**settings, **os.environ},
)
