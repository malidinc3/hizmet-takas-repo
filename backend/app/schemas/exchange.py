from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

RecordId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]
Message = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
ExchangeStatus = Literal["pending", "accepted", "rejected", "cancelled", "completed"]
ExchangeAction = Literal["accept", "reject", "cancel", "complete"]


class ExchangeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    receiver_id: RecordId
    offered_service_id: RecordId
    requested_service_id: RecordId
    message: Message | None = None
    terms: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)] = (
        "Mutual service exchange"
    )


class ExchangeRead(ExchangeCreate):
    id: int
    sender_id: int
    status: ExchangeStatus
    sender_confirmed: bool
    receiver_confirmed: bool


class ReviewCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: Annotated[int, Field(strict=True, ge=1, le=5)]
    comment: Message | None = None


class ReviewRead(ReviewCreate):
    id: int
    exchange_id: int
    reviewer_id: int
    reviewee_id: int


class Match(BaseModel):
    user_id: int
    offered_service_id: int
    suggested_exchange_service_id: int
    match_score: float = 1.0


class MatchResults(BaseModel):
    matches: list[Match]
