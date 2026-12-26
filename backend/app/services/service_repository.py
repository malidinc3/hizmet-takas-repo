from collections.abc import Callable
from dataclasses import replace
from threading import Lock
from typing import Protocol

from app.models.service import Category, City, SearchFilters, ServiceListing, ServiceType, Skill, validate_details


class ServiceNotFound(Exception):
    pass


class ServiceOwnershipError(Exception):
    pass


class CustomCatalogUnavailable(Exception):
    pass


class ServiceRepository(Protocol):
    def list_skills(self) -> tuple[Skill, ...]: ...
    def list_categories(self) -> tuple[Category, ...]: ...
    def list_cities(self) -> tuple[City, ...]: ...

    def list_for_user(self, user_id: int, include_paused: bool = False) -> list[ServiceListing]: ...

    def search(self, keyword: str, kind: ServiceType | None, filters: SearchFilters) -> list[ServiceListing]: ...

    def create(
        self, *, user_id: int, skill_id: int, type: ServiceType, description: str, **details
    ) -> ServiceListing: ...

    def update_owned(
        self, service_id: int, user_id: int, changes: dict
    ) -> ServiceListing: ...

    def delete_owned(self, service_id: int, user_id: int) -> None: ...


class InMemoryServiceRepository:
    def __init__(self, load_skills: Callable[[], tuple[Skill, ...]] | None = None) -> None:
        self._load_skills = load_skills
        self._skills = (
            Skill(id=1, name="English lessons", category_id=1),
            Skill(id=2, name="Web design", category_id=2),
            Skill(id=3, name="Photography", category_id=3),
        )
        self._services: dict[int, ServiceListing] = {}
        self._next_id = 1
        self._lock = Lock()

    def list_skills(self) -> tuple[Skill, ...]:
        if self._load_skills is not None:
            return self._load_skills()
        return self._skills

    def list_categories(self) -> tuple[Category, ...]:
        return (Category(1, "Languages", "languages"), Category(2, "Design", "design"), Category(3, "Arts", "arts"))

    def list_cities(self) -> tuple[City, ...]:
        return (City(1, "İzmir", "35"), City(2, "İstanbul", "34"), City(3, "Ankara", "06"), City(4, "Bursa", "16"))

    def list_for_user(self, user_id: int, include_paused: bool = False) -> list[ServiceListing]:
        with self._lock:
            return [listing for listing in self._services.values()
                    if listing.user_id == user_id and (include_paused or not listing.paused)]

    def search(self, keyword: str, kind: ServiceType | None, filters: SearchFilters = SearchFilters()) -> list[ServiceListing]:
        term = _search_text(keyword)
        skills = {skill.id: skill for skill in self.list_skills()}
        matching_skills = {skill.id for skill in skills.values() if term and term in _search_text(skill.name)}
        with self._lock:
            rows = [
                listing
                for listing in self._services.values()
                if not listing.paused and (kind is None or listing.type == kind)
                and listing.user_id != filters.exclude_user_id
                and (filters.category_id is None or (skills.get(listing.skill_id) and skills[listing.skill_id].category_id == filters.category_id))
                and (filters.city_id is None or listing.city_id == filters.city_id)
                and (not filters.skill_ids or listing.skill_id in filters.skill_ids)
                and filters.district_id is None
                and (filters.delivery_mode is None or (listing.delivery_mode or "online") == filters.delivery_mode)
                and (filters.experience_level is None or listing.experience_level == filters.experience_level)
                and filters.min_rating is None
                and (
                    listing.skill_id in matching_skills
                    or term in _search_text(listing.description)
                )
            ]
        if filters.sort == "newest":
            rows.reverse()
        elif filters.sort == "name":
            rows.sort(key=lambda row: _search_text(skills[row.skill_id].name) if row.skill_id in skills else "")
        elif filters.sort == "same_city" and filters.preferred_city_id is not None:
            rows.sort(key=lambda row: row.city_id != filters.preferred_city_id)
        end = None if filters.limit is None else filters.offset + filters.limit
        return rows[filters.offset:end]

    def create(
        self, *, user_id: int, skill_id: int, type: ServiceType, description: str, **details
    ) -> ServiceListing:
        if details.get("title") is not None:
            raise CustomCatalogUnavailable
        with self._lock:
            listing = ServiceListing(
                id=self._next_id,
                user_id=user_id,
                skill_id=skill_id,
                type=type,
                description=description,
                **details,
            )
            validate_details(listing)
            self._services[listing.id] = listing
            self._next_id += 1
            return listing

    def update_owned(
        self, service_id: int, user_id: int, changes: dict
    ) -> ServiceListing:
        if any(key in changes for key in ("title", "category_id", "new_category")):
            raise CustomCatalogUnavailable
        with self._lock:
            listing = self._get_owned(service_id, user_id)
            updated = replace(listing, **changes)
            validate_details(updated)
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
