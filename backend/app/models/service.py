from dataclasses import dataclass
from typing import Literal

ServiceType = Literal["offered", "wanted"]
DeliveryMode = Literal["online", "in_person", "hybrid"]
ExperienceLevel = Literal["beginner", "intermediate", "advanced", "any"]
NeedPriority = Literal["low", "normal", "high"]
SearchSort = Literal["oldest", "newest", "name", "rating", "completed", "same_city"]


@dataclass(frozen=True)
class Category:
    id: int
    name: str
    slug: str


@dataclass(frozen=True)
class City:
    id: int
    name: str
    code: str


@dataclass(frozen=True)
class Skill:
    id: int
    name: str
    category_id: int | None = None


@dataclass(frozen=True)
class ServiceListing:
    id: int
    user_id: int
    skill_id: int
    type: ServiceType
    description: str
    delivery_mode: DeliveryMode | None = None
    city_id: int | None = None
    experience_level: ExperienceLevel | None = None
    need_priority: NeedPriority | None = None
    paused: bool | None = None
    title: str | None = None
    category_id: int | None = None
    category_name: str | None = None
    category_status: Literal["pending", "approved", "rejected"] | None = None


@dataclass(frozen=True)
class SearchFilters:
    category_id: int | None = None
    city_id: int | None = None
    district_id: int | None = None
    skill_ids: tuple[int, ...] = ()
    delivery_mode: DeliveryMode | None = None
    experience_level: ExperienceLevel | None = None
    min_rating: float | None = None
    preferred_city_id: int | None = None
    sort: SearchSort = "oldest"
    limit: int | None = None
    offset: int = 0
    exclude_user_id: int | None = None


class InvalidListingDetails(Exception):
    pass


def validate_details(listing: ServiceListing) -> None:
    if listing.delivery_mode in {"in_person", "hybrid"} and listing.city_id is None:
        raise InvalidListingDetails("City required for in-person and hybrid services")
    if listing.type == "offered" and (listing.need_priority is not None or listing.experience_level == "any"):
        raise InvalidListingDetails("Priority and flexible experience apply only to wanted services")
