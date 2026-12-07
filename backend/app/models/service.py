from dataclasses import dataclass
from typing import Literal

ServiceType = Literal["offered", "wanted"]


@dataclass(frozen=True)
class Skill:
    id: int
    name: str


@dataclass(frozen=True)
class ServiceListing:
    id: int
    user_id: int
    skill_id: int
    type: ServiceType
    description: str
