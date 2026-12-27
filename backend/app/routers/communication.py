from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Path, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from starlette.concurrency import run_in_threadpool

from app.routers.profile_details import details, image_body
from app.routers.profiles import CurrentProfileId
from app.schemas.input import ValidateText
from app.services.communication import CommunicationForbidden, CommunicationNotFound, CommunicationUnavailable
from app.services.profile_details import AvatarMissing, SupabaseAvatars

router = APIRouter(tags=["Communication"])
RecordId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]
IdPath = Annotated[int, Path(gt=0, lt=2**63)]
PageSize = Annotated[int, Query(ge=1, le=100)]
Cursor = Annotated[int | None, Query(gt=0, lt=2**63)]
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000), ValidateText]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ConversationCreate(Input):
    user_id: RecordId


class MessageCreate(Input):
    body: Body


class ReportCreate(Input):
    target_user_id: RecordId | None = None
    target_service_id: RecordId | None = None
    target_message_id: RecordId | None = None
    reason_code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50), ValidateText]
    details: Body | None = None

    @model_validator(mode="after")
    def one_target(self):
        if sum(value is not None for value in (self.target_user_id, self.target_service_id, self.target_message_id)) != 1:
            raise ValueError("Select exactly one report target")
        return self


class ReportResolution(Input):
    status: Literal["resolved", "dismissed"]
    reason: Body | None = None


def service(request: Request):
    if request.app.state.communication is None:
        raise CommunicationUnavailable
    return request.app.state.communication


@router.get("/users/me/capabilities")
def capabilities(actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        rows = connection.execute(
            "SELECT r.code FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id WHERE ur.user_id = %s",
            (actor,),
        ).fetchall()
    roles = {row["code"] for row in rows}
    return {"categories": "admin" in roles, "moderation": bool(roles & {"admin", "moderator"}),
            "research": "researcher" in roles}


@router.post("/conversations", status_code=201)
def create_conversation(data: ConversationCreate, actor: CurrentProfileId, request: Request):
    return service(request).start(actor, data.user_id)


@router.get("/conversations")
def list_conversations(actor: CurrentProfileId, request: Request, limit: PageSize = 30,
                       before_id: Cursor = None, include_preview: bool = False):
    return service(request).conversations(actor, limit, before_id, include_preview)


@router.get("/conversations/{id}/messages")
def list_messages(id: IdPath, actor: CurrentProfileId, request: Request, limit: PageSize = 30, before_id: Cursor = None):
    return service(request).messages(actor, id, limit, before_id)


@router.post("/conversations/{id}/messages", status_code=201)
def send_message(id: IdPath, data: MessageCreate, actor: CurrentProfileId, request: Request):
    return service(request).send(actor, id, data.body)


def store_message_image(request, actor, conversation_id, data, media_type):
    messages = service(request)
    messages.check_contact(actor, conversation_id)
    storage = details(request)
    key = f"messages/{uuid4().hex}"
    media = storage._storage()
    if isinstance(media, SupabaseAvatars):
        media.require_private()
    media.put(key, data, media_type)
    try:
        return messages.send(actor, conversation_id, "Fotoğraf", image_key=key)
    except (CommunicationNotFound, CommunicationForbidden, CommunicationUnavailable):
        storage._cleanup(key)
        raise


@router.post("/conversations/{id}/images", status_code=201)
async def send_image(id: IdPath, actor: CurrentProfileId, request: Request):
    data, media_type = await image_body(request)
    return await run_in_threadpool(store_message_image, request, actor, id, data, media_type)


@router.get("/conversations/{id}/messages/{message_id}/image", response_class=Response)
def read_image(id: IdPath, message_id: IdPath, actor: CurrentProfileId, request: Request):
    key = service(request).image_key(actor, id, message_id)
    try:
        image, media_type = details(request)._storage().get(key)
    except AvatarMissing:
        raise CommunicationNotFound from None
    return Response(image, media_type=media_type, headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })


@router.post("/exchanges/{id}/messages", status_code=201)
def send_exchange_message(id: IdPath, data: MessageCreate, actor: CurrentProfileId, request: Request):
    return service(request).send_exchange_message(actor, id, data.body)


@router.get("/notifications/counts")
def unread_counts(actor: CurrentProfileId, request: Request):
    return service(request).unread_counts(actor)


@router.patch("/conversations/{id}/read")
def read_conversation(id: IdPath, actor: CurrentProfileId, request: Request, through_id: int = Query(gt=0)):
    service(request).read_conversation(actor, id, through_id)
    return {"read": True}


@router.get("/notifications")
def list_notifications(actor: CurrentProfileId, request: Request, limit: PageSize = 30, before_id: Cursor = None,
                       unread: bool = False, activity: bool = False):
    if activity:
        with service(request).connection() as connection:
            return connection.execute(
                "SELECT id FROM public.notifications WHERE recipient_id = %s ORDER BY id DESC LIMIT 1", (actor,)
            ).fetchall()
    return service(request).notifications(actor, limit, before_id, unread)


@router.patch("/notifications/{id}/read")
def mark_read(id: IdPath, actor: CurrentProfileId, request: Request):
    return service(request).mark_read(actor, id)


@router.get("/blocks")
def list_blocks(actor: CurrentProfileId, request: Request):
    return service(request).blocks(actor)


@router.put("/blocks/{id}", status_code=204, response_class=Response)
def block_user(id: IdPath, actor: CurrentProfileId, request: Request):
    service(request).block(actor, id, True)
    return Response(status_code=204)


@router.delete("/blocks/{id}", status_code=204, response_class=Response)
def unblock_user(id: IdPath, actor: CurrentProfileId, request: Request):
    service(request).block(actor, id, False)
    return Response(status_code=204)


@router.post("/reports", status_code=201)
def create_report(data: ReportCreate, actor: CurrentProfileId, request: Request):
    return service(request).report(actor, data)


@router.get("/moderation/reports")
def list_reports(actor: CurrentProfileId, request: Request, limit: PageSize = 30, before_id: Cursor = None):
    return service(request).reports(actor, limit, before_id)


@router.patch("/moderation/reports/{id}")
def resolve_report(id: IdPath, data: ReportResolution, actor: CurrentProfileId, request: Request):
    return service(request).resolve(actor, id, data.status, data.reason)
