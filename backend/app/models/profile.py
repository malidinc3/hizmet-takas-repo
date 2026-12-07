from dataclasses import dataclass


@dataclass(frozen=True)
class Profile:
    id: int
    name: str
    email: str
    bio: str | None
