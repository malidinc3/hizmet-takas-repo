from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.input import ValidateText

RecordId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]
Message = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
Terms = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
ExchangeStatus = Literal["pending", "accepted", "rejected", "cancelled", "completed"]
ExchangeAction = Literal["accept", "reject", "cancel", "complete"]


class ExchangeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    receiver_id: RecordId
    offered_service_id: RecordId
    requested_service_id: RecordId
    message: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000), ValidateText] | None = None
    terms: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000), ValidateText] = (
        "Mutual service exchange"
    )


class ExchangeRead(ExchangeCreate):
    message: Message | None = None
    terms: Terms = "Mutual service exchange"
    id: int
    sender_id: int
    status: ExchangeStatus
    sender_confirmed: bool
    receiver_confirmed: bool


class ReviewCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: Annotated[int, Field(strict=True, ge=1, le=5)]
    comment: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000), ValidateText] | None = None


class ReviewRead(ReviewCreate):
    comment: Message | None = None
    id: int
    exchange_id: int
    reviewer_id: int
    reviewee_id: int


class Match(BaseModel):
    user_id: int
    offered_service_id: int
    suggested_exchange_service_id: int
    match_score: float | None = 1.0
    match_source: Literal["catalog"] | None = None
    reason: str | None = None


class MatchResults(BaseModel):
    matches: list[Match]
