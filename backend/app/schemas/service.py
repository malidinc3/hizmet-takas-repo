from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.models.service import ServiceType

SkillId = Annotated[int, Field(strict=True, gt=0)]
Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class ServiceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skill_id: SkillId
    type: ServiceType
    description: Description


class ServiceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skill_id: SkillId | SkipJsonSchema[None] = None
    type: ServiceType | SkipJsonSchema[None] = None
    description: Description | SkipJsonSchema[None] = None

    @field_validator("skill_id", "type", "description")
    @classmethod
    def reject_null(cls, value: int | str | None) -> int | str:
        if value is None:
            raise ValueError("Field cannot be null")
        return value


class SkillRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class ServiceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    skill_id: int
    type: ServiceType
    description: str
