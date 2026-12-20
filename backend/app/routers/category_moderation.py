from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request

from app.routers.communication import Input, service
from app.routers.profiles import CurrentProfileId

router = APIRouter(prefix="/moderation/categories", tags=["Category moderation"])


class Decision(Input):
    status: Literal["approved", "rejected"]


def require_admin(connection, user_id):
    if not connection.execute(
        """SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
           WHERE ur.user_id = %s AND r.code = 'admin'""", (user_id,),
    ).fetchone():
        raise HTTPException(403, "Admin role required")


@router.get("")
def pending_categories(actor: CurrentProfileId, request: Request,
                       limit: Annotated[int, Query(ge=1, le=100)] = 30,
                       after_id: Annotated[int, Query(ge=0, lt=2**63)] = 0):
    with service(request).connection() as connection:
        require_admin(connection, actor)
        return connection.execute(
            """SELECT c.id, c.name, ARRAY(
                   SELECT coalesce(l.title, s.name) || ' — ' || l.description
                   FROM public.user_services l JOIN public.skills s ON s.id = l.skill_id
                   WHERE s.category_id = c.id AND l.archived_at IS NULL ORDER BY l.id LIMIT 5
               ) AS listing_examples
               FROM public.categories c WHERE c.review_status = 'pending' AND c.id > %s
               ORDER BY c.id LIMIT %s""", (after_id, limit),
        ).fetchall()


@router.patch("/{id}")
def review_category(id: Annotated[int, Path(gt=0, lt=2**63)], data: Decision,
                    actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_admin(connection, actor)
        row = connection.execute(
            """UPDATE public.categories SET review_status = %s, is_active = %s, reviewed_by = %s, reviewed_at = now()
               WHERE id = %s AND review_status = 'pending' RETURNING id, name, review_status""",
            (data.status, data.status == "approved", actor, id),
        ).fetchone()
        if row is None:
            raise HTTPException(409, "Category has already been reviewed or does not exist")
        return row
