import os
from pathlib import Path

from dotenv import dotenv_values
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.routers.profiles import router as profiles_router
from app.routers.search import router as search_router
from app.routers.services import router as services_router
from app.services.profile_repository import InMemoryProfileRepository
from app.services.profiles import ProfileService
from app.services.service_repository import InMemoryServiceRepository
from app.services.services import ServiceListingService
from app.services.skill_catalog import PostgresSkillCatalog, SkillCatalogUnavailable


def health() -> dict[str, str]:
    """Liveness only; does not check database connectivity."""
    return {"status": "ok"}


def create_app(database_url: str | None = None) -> FastAPI:
    app = FastAPI(title="MIS 411 Service Exchange", version="0.1.0")
    repository = InMemoryProfileRepository()
    profile_service = ProfileService(repository)
    app.state.profile_service = profile_service
    catalog = PostgresSkillCatalog(database_url) if database_url else None
    listings = InMemoryServiceRepository(catalog.list_skills if catalog else None)
    app.state.listing_service = ServiceListingService(listings, profile_service)

    @app.exception_handler(SkillCatalogUnavailable)
    async def catalog_unavailable(request: Request, error: SkillCatalogUnavailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": "Skill catalog unavailable"})
    app.state.demo_profile_id = None
    if os.getenv("PROFILE_DEMO_MODE") == "local":
        demo = repository.create(
            name="Demo User", email="demo@example.test", bio="Local demo profile."
        )
        app.state.demo_profile_id = demo.id

    app.add_api_route("/health", health, methods=["GET"], tags=["Health"])
    app.include_router(profiles_router)
    app.include_router(services_router)
    app.include_router(search_router)
    return app


settings = dotenv_values(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
app = create_app(database_url=os.environ.get("DATABASE_URL", settings.get("DATABASE_URL")))
