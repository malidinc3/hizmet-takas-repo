from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from pydantic.json_schema import SkipJsonSchema

from app.schemas.input import ValidateText
from app.models.service import DeliveryMode, ExperienceLevel, NeedPriority, ServiceType

SkillId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]
Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500), ValidateText
]


class ListingDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")
    delivery_mode: DeliveryMode | None = None
    city_id: SkillId | None = None
    experience_level: ExperienceLevel | None = None
    need_priority: NeedPriority | None = None


class ServiceCreate(ListingDetails):

    skill_id: SkillId | None = None
    type: ServiceType
    description: Description
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100), ValidateText] | None = None
    category_id: SkillId | None = None
    new_category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60), ValidateText] | None = None

    @model_validator(mode="after")
    def choose_service(self):
        if self.new_category is not None and len(self.description) < 70:
            raise ValueError("Kategori onayı için açıklama en az 70 karakter olmalı.")
        if self.skill_id is not None:
            if self.title is None and self.category_id is None and self.new_category is None:
                return self
        elif self.title is not None and (self.category_id is None) != (self.new_category is None):
            return self
        raise ValueError("Provide a skill ID or a title and exactly one category")


class ServiceUpdate(ListingDetails):

    skill_id: SkillId | SkipJsonSchema[None] = None
    type: ServiceType | SkipJsonSchema[None] = None
    description: Description | SkipJsonSchema[None] = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100), ValidateText] | None = None
    category_id: SkillId | None = None
    new_category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60), ValidateText] | None = None

    @field_validator("skill_id", "type", "description", "title", "category_id", "new_category")
    @classmethod
    def reject_null(cls, value: int | str | None) -> int | str:
        if value is None:
            raise ValueError("Field cannot be null")
        return value

    @model_validator(mode="after")
    def validate_category(self):
        if self.category_id is not None and self.new_category is not None:
            raise ValueError("Select one category")
        if self.skill_id is not None and any(value is not None for value in (self.title, self.category_id, self.new_category)):
            raise ValueError("Choose a skill ID or a custom service")
        return self


class SkillRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    category_id: int | None = None


class ServiceRead(ListingDetails):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    skill_id: int
    type: ServiceType
    description: str
    paused: bool | None = None
    title: str | None = None
    category_id: int | None = None
    category_name: str | None = None
    category_status: Literal["pending", "approved", "rejected"] | None = None


class CategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str


class CityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str
