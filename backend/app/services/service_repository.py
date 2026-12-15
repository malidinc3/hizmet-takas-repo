from collections.abc import Callable
from dataclasses import replace
from itertools import islice
from threading import Lock
from typing import Protocol

from app.models.service import ServiceListing, ServiceType, Skill


class ServiceNotFound(Exception):
    pass


class ServiceOwnershipError(Exception):
    pass


class ServiceRepository(Protocol):
    def list_skills(self) -> tuple[Skill, ...]: ...

    def list_for_user(self, user_id: int) -> list[ServiceListing]: ...

    def search(
        self, keyword: str, kind: ServiceType | None, *, limit: int | None = None, offset: int = 0
    ) -> list[ServiceListing]: ...

    def create(
        self, *, user_id: int, skill_id: int, type: ServiceType, description: str
    ) -> ServiceListing: ...

    def update_owned(
        self, service_id: int, user_id: int, changes: dict[str, int | str]
    ) -> ServiceListing: ...

    def delete_owned(self, service_id: int, user_id: int) -> None: ...


class InMemoryServiceRepository:
    def __init__(self, load_skills: Callable[[], tuple[Skill, ...]] | None = None) -> None:
        self._load_skills = load_skills
        self._skills = (
            Skill(id=1, name="English lessons"),
            Skill(id=2, name="Web design"),
            Skill(id=3, name="Photography"),
        )
        self._services: dict[int, ServiceListing] = {}
        self._next_id = 1
        self._lock = Lock()

    def list_skills(self) -> tuple[Skill, ...]:
        if self._load_skills is not None:
            return self._load_skills()
        return self._skills

    def list_for_user(self, user_id: int) -> list[ServiceListing]:
        with self._lock:
            return [listing for listing in self._services.values() if listing.user_id == user_id]

    def search(
        self, keyword: str, kind: ServiceType | None, *, limit: int | None = None, offset: int = 0
    ) -> list[ServiceListing]:
        term = _search_text(keyword)
        matching_skills = set()
        if term:
            matching_skills = {skill.id for skill in self.list_skills() if term in _search_text(skill.name)}
        with self._lock:
            matches = (
                listing
                for listing in self._services.values()
                if (kind is None or listing.type == kind)
                and (
                    listing.skill_id in matching_skills
                    or term in _search_text(listing.description)
                )
            )
            return list(islice(matches, offset, None if limit is None else offset + limit))

    def create(
        self, *, user_id: int, skill_id: int, type: ServiceType, description: str
    ) -> ServiceListing:
        with self._lock:
            listing = ServiceListing(
                id=self._next_id,
                user_id=user_id,
                skill_id=skill_id,
                type=type,
                description=description,
            )
            self._services[listing.id] = listing
            self._next_id += 1
            return listing

    def update_owned(
        self, service_id: int, user_id: int, changes: dict[str, int | str]
    ) -> ServiceListing:
        with self._lock:
            listing = self._get_owned(service_id, user_id)
            updated = replace(listing, **changes)
            self._services[service_id] = updated
            return updated

    def delete_owned(self, service_id: int, user_id: int) -> None:
        with self._lock:
            self._get_owned(service_id, user_id)
            del self._services[service_id]

    def _get_owned(self, service_id: int, user_id: int) -> ServiceListing:
        listing = self._services.get(service_id)
        if listing is None:
            raise ServiceNotFound
        if listing.user_id != user_id:
            raise ServiceOwnershipError
        return listing


def _search_text(text: str) -> str:
    """Fold case and treat Turkish dotted and dotless I as equivalent in search."""
    return text.casefold().replace("i\u0307", "i").replace("ı", "i")
