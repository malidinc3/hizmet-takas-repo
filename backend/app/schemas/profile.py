from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.schemas.input import ValidateText

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100), ValidateText]
Bio = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500), ValidateText]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=254,
        pattern=r"^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$",
    ),
    ValidateText,
]


class ProfileCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    email: Email
    bio: Bio | None = None


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name | SkipJsonSchema[None] = None
    bio: Bio | None = None

    @field_validator("name")
    @classmethod
    def reject_null_name(cls, name: str | None) -> str:
        if name is None:
            raise ValueError("Name cannot be null")
        return name


class PublicProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    bio: str | None


class PrivateProfile(PublicProfile):
    email: str
