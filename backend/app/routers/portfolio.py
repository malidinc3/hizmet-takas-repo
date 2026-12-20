from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Path, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from starlette.concurrency import run_in_threadpool

from app.routers.communication import service
from app.routers.profile_details import details, image_body
from app.routers.profiles import CurrentProfileId, ProfileServiceDep, _get_profile
from app.schemas.input import ValidateText
from app.services.communication import CommunicationNotFound, CommunicationUnavailable
from app.services.profile_details import AvatarMissing

router = APIRouter(tags=["Portfolio"])
RecordId = Annotated[int, Field(strict=True, gt=0, lt=2**63)]
IdPath = Annotated[int, Path(gt=0, lt=2**63)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100), ValidateText]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500), ValidateText]


class PortfolioWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    service_id: RecordId
    title: Title
    description: Description | None = None


def require_service(connection, user_id, service_id):
    if connection.execute(
        """SELECT 1 FROM public.user_services WHERE id = %s AND user_id = %s AND type = 'offered'
           AND archived_at IS NULL FOR SHARE""", (service_id, user_id),
    ).fetchone() is None:
        raise CommunicationNotFound


@router.get("/users/me/portfolio")
def list_own_portfolio(actor: CurrentProfileId, request: Request,
                       limit: Annotated[int, Query(ge=1, le=100)] = 30,
                       offset: Annotated[int, Query(ge=0, le=10_000)] = 0):
    return portfolio_rows(request, actor, None, limit, offset, own=True)


@router.get("/users/{id}/portfolio")
def list_portfolio(id: IdPath, request: Request, profiles: ProfileServiceDep,
                   service_id: Annotated[int | None, Query(gt=0, lt=2**63)] = None,
                   limit: Annotated[int, Query(ge=1, le=100)] = 30,
                   offset: Annotated[int, Query(ge=0, le=10_000)] = 0):
    _get_profile(id, profiles)
    return portfolio_rows(request, id, service_id, limit, offset)


def portfolio_rows(request, profile_id, service_id, limit, offset, *, own=False):
    with service(request).connection() as connection:
        rows = connection.execute(
            """SELECT p.id, p.service_id, p.title, p.description,
               EXISTS (SELECT 1 FROM public.portfolio_assets a WHERE a.portfolio_item_id = p.id) AS has_image
               FROM public.portfolio_items p WHERE p.user_id = %s AND (%s::bigint IS NULL OR p.service_id = %s)
               AND (%s OR p.service_id IS NULL OR EXISTS (SELECT 1 FROM public.discoverable_services s WHERE s.id = p.service_id))
               ORDER BY p.position, p.id DESC LIMIT %s OFFSET %s""", (profile_id, service_id, service_id, own, limit, offset),
        ).fetchall()
    return [{**row, "image_url": f"/portfolio/{row['id']}/image" if row["has_image"] else None} for row in rows]


@router.post("/portfolio", status_code=201)
def create_portfolio(data: PortfolioWrite, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_service(connection, actor, data.service_id)
        return connection.execute(
            """INSERT INTO public.portfolio_items (user_id, service_id, title, description) VALUES (%s, %s, %s, %s)
               RETURNING id, service_id, title, description""", (actor, data.service_id, data.title, data.description),
        ).fetchone()


@router.put("/portfolio/{id}")
def update_portfolio(id: IdPath, data: PortfolioWrite, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_service(connection, actor, data.service_id)
        row = connection.execute(
            """UPDATE public.portfolio_items SET service_id = %s, title = %s, description = %s
               WHERE id = %s AND user_id = %s RETURNING id, service_id, title, description""",
            (data.service_id, data.title, data.description, id, actor),
        ).fetchone()
        if row is None:
            raise CommunicationNotFound
        return row


def lock_item(connection, item_id, actor):
    if connection.execute(
        "SELECT 1 FROM public.portfolio_items WHERE id = %s AND user_id = %s FOR UPDATE", (item_id, actor),
    ).fetchone() is None:
        raise CommunicationNotFound


def remove_assets(connection, item_id):
    return connection.execute(
        "DELETE FROM public.portfolio_assets WHERE portfolio_item_id = %s RETURNING storage_key", (item_id,),
    ).fetchall()


@router.delete("/portfolio/{id}", status_code=204, response_class=Response)
def delete_portfolio(id: IdPath, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        lock_item(connection, id, actor)
        old = remove_assets(connection, id)
        if old:
            details(request)._storage()
        connection.execute("DELETE FROM public.portfolio_items WHERE id = %s", (id,))
    for asset in old:
        details(request)._cleanup(asset["storage_key"])
    return Response(status_code=204)


def save_asset(request, item_id, actor, data, media_type):
    storage = details(request)
    key = f"portfolio/{actor}/{uuid4().hex}"
    with service(request).connection() as connection:
        lock_item(connection, item_id, actor)
    storage._storage().put(key, data, media_type)
    try:
        with service(request).connection() as connection:
            lock_item(connection, item_id, actor)
            old = remove_assets(connection, item_id)
            connection.execute(
                "INSERT INTO public.portfolio_assets (portfolio_item_id, storage_key, media_type) VALUES (%s, %s, %s)",
                (item_id, key, media_type),
            )
    except (CommunicationUnavailable, CommunicationNotFound):
        storage._cleanup(key)
        raise
    for asset in old:
        storage._cleanup(asset["storage_key"])


@router.put("/portfolio/{id}/image", status_code=204, response_class=Response)
async def upload_portfolio_image(id: IdPath, actor: CurrentProfileId, request: Request):
    body, media_type = await image_body(request)
    await run_in_threadpool(save_asset, request, id, actor, body, media_type)
    return Response(status_code=204)


@router.get("/portfolio/{id}/image", response_class=Response)
def read_portfolio_image(id: IdPath, request: Request):
    with service(request).connection() as connection:
        row = connection.execute(
            """SELECT a.storage_key FROM public.portfolio_assets a JOIN public.portfolio_items p ON p.id = a.portfolio_item_id
               WHERE p.id = %s AND (p.service_id IS NULL OR EXISTS (SELECT 1 FROM public.discoverable_services s WHERE s.id = p.service_id))
               ORDER BY a.position, a.id LIMIT 1""", (id,),
        ).fetchone()
    if row is None:
        raise CommunicationNotFound
    try:
        data, media_type = details(request)._storage().get(row["storage_key"])
    except AvatarMissing:
        raise HTTPException(404, "Image not found") from None
    return Response(data, media_type=media_type, headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache"})
