from app.models.service import Category, City, SearchFilters, ServiceListing, ServiceType, Skill
from app.schemas.service import ServiceCreate, ServiceUpdate
from app.services.profiles import ProfileService
from app.services.service_repository import ServiceRepository


class SkillNotFound(Exception):
    pass


class CityNotFound(Exception):
    pass


class ServiceListingService:
    def __init__(self, repository: ServiceRepository, profiles: ProfileService) -> None:
        self._repository = repository
        self._profiles = profiles

    def list_skills(self) -> tuple[Skill, ...]:
        return self._repository.list_skills()

    def list_categories(self) -> tuple[Category, ...]:
        return self._repository.list_categories()

    def list_cities(self) -> tuple[City, ...]:
        return self._repository.list_cities()

    def list_for_user(self, user_id: int) -> list[ServiceListing]:
        self._profiles.get(user_id)
        return self._repository.list_for_user(user_id)

    def list_mine(self, user_id: int) -> list[ServiceListing]:
        return self._repository.list_for_user(user_id, include_paused=True)

    def search(self, keyword: str, kind: ServiceType | None, filters: SearchFilters = SearchFilters()) -> list[ServiceListing]:
        return self._repository.search(keyword.strip(), kind, filters)

    def create(self, user_id: int, data: ServiceCreate) -> ServiceListing:
        self._profiles.get(user_id)
        if data.skill_id is not None:
            self._require_skill(data.skill_id)
        self._require_city(data.city_id)
        values = data.model_dump(exclude_none=True)
        values.setdefault("skill_id", None)
        return self._repository.create(user_id=user_id, **values)

    def update(self, user_id: int, service_id: int, data: ServiceUpdate) -> ServiceListing:
        if data.skill_id is not None:
            self._require_skill(data.skill_id)
        self._require_city(data.city_id)
        return self._repository.update_owned(service_id, user_id, data.model_dump(exclude_unset=True))

    def set_availability(self, user_id: int, service_id: int, active: bool) -> ServiceListing:
        return self._repository.update_owned(service_id, user_id, {"paused": None if active else True})

    def delete(self, user_id: int, service_id: int) -> None:
        self._repository.delete_owned(service_id, user_id)

    def _require_skill(self, skill_id: int) -> None:
        if all(skill.id != skill_id for skill in self._repository.list_skills()):
            raise SkillNotFound

    def _require_city(self, city_id: int | None) -> None:
        if city_id is not None and all(city.id != city_id for city in self.list_cities()):
            raise CityNotFound
