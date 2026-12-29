import os
from collections.abc import Mapping
from functools import cache
from pathlib import Path

from dotenv import dotenv_values
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.request_limits import RequestLimits
from app.routers.email_code_auth import router as email_code_router
from app.routers.password_auth import router as password_auth_router
from app.routers.account_settings import router as account_settings_router
from app.routers.email_verification import router as email_verification_router
from app.routers.exchanges import router as exchanges_router
from app.routers.profiles import router as profiles_router
from app.routers.profile_details import router as profile_details_router
from app.routers.communication import router as communication_router
from app.routers.portfolio import router as portfolio_router
from app.routers.research import router as research_router
from app.routers.category_moderation import router as category_moderation_router
from app.routers.search import router as search_router
from app.routers.services import router as services_router
from app.models.service import InvalidListingDetails
from app.services.postgres_listings import ListingStoreUnavailable, PostgresListingRepository
from app.services.email_verification import configured_verification
from app.services.email_code_auth import CodeUnavailable, configured_code_auth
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
from app.services.profile_details import DetailsUnavailable, InvalidLocation, ProfileDetails, configured_avatars
from app.services.communication import Communication, CommunicationForbidden, CommunicationNotFound, CommunicationUnavailable
from app.services.service_repository import CustomCatalogUnavailable, InMemoryServiceRepository
from app.services.services import CityNotFound, ServiceListingService
from app.services.skill_catalog import SkillCatalogUnavailable
from app.services.semantic_matching import ModelUnavailable, embed
from app.routers.match_reviews import router as match_reviews_router


def health() -> dict[str, str]:
    """Liveness only; does not check database connectivity."""
    return {"status": "ok"}


def create_app(
    database_url: str | None = None,
    *,
    verification_settings: Mapping[str, str | None] | None = None,
    frontend_origins: tuple[str, ...] = (),
    matching_mode: str = "exact",
) -> FastAPI:
    app = FastAPI(title="Hizmatch", version="0.1.0")
    app.add_middleware(RequestLimits)
    if frontend_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=frontend_origins,
            allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
            allow_headers=["Content-Type", "X-Local-Demo-User", "Authorization"],
        )
    auth_settings = verification_settings or {}
    app.state.email_code_mode = auth_settings.get("AUTH_EMAIL_CODE_MODE") == "smtp"
    app.state.email_code_auth = (
        configured_code_auth(database_url, auth_settings)
        if database_url and app.state.email_code_mode else None
    )
    app.state.email_verification = (
        configured_verification(database_url, verification_settings) if database_url and verification_settings
        and not app.state.email_code_mode
        else None
    )
    postgres_profiles = PostgresProfileRepository(database_url) if database_url else None
    repository: ProfileRepository = postgres_profiles or InMemoryProfileRepository()
    profile_service = ProfileService(repository)
    app.state.profile_service = profile_service
    storage_settings = {**dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False), **os.environ, **auth_settings}
    app.state.profile_details = ProfileDetails(database_url, configured_avatars(storage_settings)) if database_url else None
    listings = PostgresListingRepository(database_url) if database_url else InMemoryServiceRepository()
    app.state.listing_service = ServiceListingService(listings, profile_service)
    app.state.exchange_service = (
        ExchangeService(database_url, matching_mode=matching_mode) if database_url else None
    )
    app.state.communication = Communication(database_url) if database_url else None

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, error: RequestValidationError) -> JSONResponse:
        detail = [
            {
                "loc": [
                    part.encode("utf-8", "backslashreplace").decode("utf-8")
                    if isinstance(part, str) else part for part in item["loc"]
                ],
                "msg": item["msg"],
                "type": item["type"],
            }
            for item in error.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": detail})

    @app.exception_handler(ModelUnavailable)
    async def model_error(request: Request, error: ModelUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Matching model unavailable"})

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
    @app.exception_handler(CustomCatalogUnavailable)
    async def listings_unavailable(request: Request, error: ListingStoreUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Listing storage unavailable"})

    @app.exception_handler(InvalidListingDetails)
    async def invalid_listing_details(request: Request, error: InvalidListingDetails) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(error)})

    @app.exception_handler(CityNotFound)
    async def city_not_found(request: Request, error: CityNotFound) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": "City not found"})

    @app.exception_handler(CodeUnavailable)
    async def email_code_unavailable(request: Request, error: CodeUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Email code service unavailable"})

    @app.exception_handler(DetailsUnavailable)
    async def profile_details_unavailable(request: Request, error: DetailsUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Profile details storage unavailable"})

    @app.exception_handler(InvalidLocation)
    async def invalid_location(request: Request, error: InvalidLocation) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": "Select an active district in the selected city"})

    async def communication_error(request: Request, error: Exception) -> JSONResponse:
        code, message = {
            CommunicationForbidden: (403, "Operation forbidden"),
            CommunicationNotFound: (404, "Record not found"),
            CommunicationUnavailable: (503, "Communication storage unavailable"),
        }[type(error)]
        return JSONResponse(status_code=code, content={"detail": message})

    for error in (CommunicationForbidden, CommunicationNotFound, CommunicationUnavailable):
        app.add_exception_handler(error, communication_error)

    app.state.resolve_demo_profile_id = None
    app.state.allow_demo_actor_override = False
    if not app.state.email_code_mode and os.getenv("PROFILE_DEMO_MODE") == "local" and (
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

    @app.get("/health/matching", tags=["Health"])
    def matching_health():
        if app.state.exchange_service is None:
            return JSONResponse(status_code=503, content={"status": "unavailable"})
        if matching_mode != "exact":
            try:
                embed(["Hizmatch"])
            except ModelUnavailable:
                return JSONResponse(status_code=503, content={"mode": matching_mode, "status": "unavailable"})
        return {"mode": matching_mode, "status": "ok"}

    app.include_router(profiles_router)
    app.include_router(profile_details_router)
    app.include_router(communication_router)
    app.include_router(portfolio_router)
    app.include_router(research_router)
    app.include_router(category_moderation_router)
    app.include_router(services_router)
    app.include_router(search_router)
    app.include_router(exchanges_router)
    app.include_router(match_reviews_router)
    app.include_router(email_verification_router)
    app.include_router(email_code_router)
    app.include_router(password_auth_router)
    app.include_router(account_settings_router)
    return app


settings = dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
environment = {**settings, **os.environ}
app = create_app(
    database_url=environment.get("DATABASE_URL"),
    matching_mode="hybrid" if environment.get("VERCEL_ENV") == "production" else environment.get("MATCHING_MODE") or "exact",
    verification_settings=environment,
    frontend_origins=tuple(
        origin.strip() for origin in (environment.get("FRONTEND_ORIGINS") or "").split(",")
        if origin.strip() and origin.strip() != "*"
    ),
)
