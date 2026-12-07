import os

from fastapi import FastAPI

from app.routers.profiles import router as profiles_router
from app.routers.search import router as search_router
from app.routers.services import router as services_router
from app.services.profile_repository import InMemoryProfileRepository
from app.services.profiles import ProfileService
from app.services.service_repository import InMemoryServiceRepository
from app.services.services import ServiceListingService


def health() -> dict[str, str]:
    """Liveness only; does not check database connectivity."""
    return {"status": "ok"}


def create_app() -> FastAPI:
    app = FastAPI(title="MIS 411 Service Exchange", version="0.1.0")
    repository = InMemoryProfileRepository()
    profile_service = ProfileService(repository)
    app.state.profile_service = profile_service
    app.state.listing_service = ServiceListingService(InMemoryServiceRepository(), profile_service)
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


app = create_app()
