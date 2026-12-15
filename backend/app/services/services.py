from app.models.service import ServiceListing, ServiceType, Skill
from app.schemas.service import ServiceCreate, ServiceUpdate
from app.services.profiles import ProfileService
from app.services.service_repository import ServiceRepository


class SkillNotFound(Exception):
    pass


class ServiceListingService:
    def __init__(self, repository: ServiceRepository, profiles: ProfileService) -> None:
        self._repository = repository
        self._profiles = profiles

    def list_skills(self) -> tuple[Skill, ...]:
        return self._repository.list_skills()

    def list_for_user(self, user_id: int) -> list[ServiceListing]:
        self._profiles.get(user_id)
        return self._repository.list_for_user(user_id)

    def search(
        self, keyword: str, kind: ServiceType | None, *, limit: int | None = None, offset: int = 0
    ) -> list[ServiceListing]:
        return self._repository.search(keyword.strip(), kind, limit=limit, offset=offset)

    def create(self, user_id: int, data: ServiceCreate) -> ServiceListing:
        self._profiles.get(user_id)
        self._require_skill(data.skill_id)
        return self._repository.create(
            user_id=user_id, skill_id=data.skill_id, type=data.type, description=data.description
        )

    def update(self, user_id: int, service_id: int, data: ServiceUpdate) -> ServiceListing:
        if data.skill_id is not None:
            self._require_skill(data.skill_id)
        return self._repository.update_owned(service_id, user_id, data.model_dump(exclude_unset=True))

    def delete(self, user_id: int, service_id: int) -> None:
        self._repository.delete_owned(service_id, user_id)

    def _require_skill(self, skill_id: int) -> None:
        if all(skill.id != skill_id for skill in self._repository.list_skills()):
            raise SkillNotFound
