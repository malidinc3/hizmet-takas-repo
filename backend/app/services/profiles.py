from app.models.profile import Profile
from app.schemas.profile import ProfileCreate, ProfileUpdate
from app.services.profile_repository import ProfileRepository


class ProfileNotFound(Exception):
    pass


class ProfileService:
    def __init__(self, repository: ProfileRepository) -> None:
        self._repository = repository

    def create(self, data: ProfileCreate) -> Profile:
        return self._repository.create(name=data.name, email=data.email, bio=data.bio)

    def get(self, profile_id: int) -> Profile:
        profile = self._repository.get(profile_id)
        if profile is None:
            raise ProfileNotFound
        return profile

    def update(self, profile_id: int, data: ProfileUpdate) -> Profile:
        profile = self._repository.update(profile_id, data.model_dump(exclude_unset=True))
        if profile is None:
            raise ProfileNotFound
        return profile
