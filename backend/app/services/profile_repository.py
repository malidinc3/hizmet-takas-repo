from dataclasses import replace
from threading import Lock
from typing import Protocol

from app.models.profile import Profile


class EmailAlreadyExists(Exception):
    pass


class ProfileStoreUnavailable(Exception):
    pass


class ProfileRepository(Protocol):
    def create(self, *, name: str, email: str, bio: str | None) -> Profile: ...

    def get(self, profile_id: int) -> Profile | None: ...

    def update(self, profile_id: int, changes: dict[str, str | None]) -> Profile | None: ...


class InMemoryProfileRepository:
    def __init__(self) -> None:
        self._profiles: dict[int, Profile] = {}
        self._emails: set[str] = set()
        self._next_id = 1
        self._lock = Lock()

    def create(self, *, name: str, email: str, bio: str | None) -> Profile:
        with self._lock:
            if email in self._emails:
                raise EmailAlreadyExists
            profile = Profile(id=self._next_id, name=name, email=email, bio=bio)
            self._profiles[profile.id] = profile
            self._emails.add(email)
            self._next_id += 1
            return profile

    def get(self, profile_id: int) -> Profile | None:
        with self._lock:
            return self._profiles.get(profile_id)

    def update(self, profile_id: int, changes: dict[str, str | None]) -> Profile | None:
        with self._lock:
            profile = self._profiles.get(profile_id)
            if profile is None:
                return None
            updated = replace(profile, **changes)
            self._profiles[profile_id] = updated
            return updated
