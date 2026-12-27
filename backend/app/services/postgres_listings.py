from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import replace
from uuid import uuid4

import psycopg
from psycopg.rows import class_row, dict_row
from psycopg import sql

from app.services.database import database_connection
from app.models.service import Category, City, InvalidListingDetails, SearchFilters, ServiceListing, ServiceType, Skill, validate_details
from app.services.service_repository import ServiceNotFound, ServiceOwnershipError, _search_text
from app.services.skill_catalog import PostgresSkillCatalog


class ListingStoreUnavailable(Exception):
    pass


LISTING_COLUMNS = sql.SQL("""l.id, l.user_id, l.skill_id, l.type, l.description,
    NULLIF(l.delivery_mode, 'online') AS delivery_mode, l.city_id, l.experience_level,
    l.need_priority, CASE WHEN l.paused_at IS NOT NULL THEN true END AS paused, l.title,
    CASE WHEN l.title IS NOT NULL THEN (SELECT s.category_id FROM public.skills s WHERE s.id = l.skill_id) END AS category_id,
    CASE WHEN l.title IS NOT NULL THEN (SELECT c.name FROM public.skills s JOIN public.categories c ON c.id = s.category_id WHERE s.id = l.skill_id) END AS category_name,
    CASE WHEN l.title IS NOT NULL THEN (SELECT c.review_status FROM public.skills s JOIN public.categories c ON c.id = s.category_id WHERE s.id = l.skill_id) END AS category_status""")
SORT_COLUMNS = {
    "oldest": sql.SQL("l.id"),
    "newest": sql.SQL("l.id DESC"),
    "name": sql.SQL("lower(coalesce(l.title, s.name)), l.id"),
    "rating": sql.SQL("scores.rating DESC NULLS LAST, l.id"),
    "completed": sql.SQL("completed.count DESC, l.id"),
    "same_city": sql.SQL("(l.city_id = %(preferred_city_id)s) DESC NULLS LAST, l.id"),
}


class PostgresListingRepository:
    def __init__(self, database_url: str) -> None:
        self._url = database_url
        self._catalog = PostgresSkillCatalog(database_url)

    @contextmanager
    def _connect(self) -> Iterator[psycopg.Connection[ServiceListing]]:
        try:
            with database_connection(
                self._url, connect_timeout=10, row_factory=class_row(ServiceListing)
            ) as connection:
                yield connection
        except psycopg.Error:
            raise ListingStoreUnavailable from None

    def list_skills(self) -> tuple[Skill, ...]:
        return self._catalog.list_skills()

    def list_categories(self) -> tuple[Category, ...]:
        return self._catalog.list_categories()

    def list_cities(self) -> tuple[City, ...]:
        return self._catalog.list_cities()

    def list_for_user(self, user_id: int, include_paused: bool = False) -> list[ServiceListing]:
        with self._connect() as connection:
            return connection.execute(
                sql.SQL("""SELECT {} FROM public.user_services l WHERE l.user_id = %s
                    AND l.archived_at IS NULL AND (%s OR EXISTS (SELECT 1 FROM public.discoverable_services v WHERE v.id = l.id)) ORDER BY l.id""").format(LISTING_COLUMNS),
                (user_id, include_paused),
            ).fetchall()

    def search(self, keyword: str, kind: ServiceType | None, filters: SearchFilters = SearchFilters()) -> list[ServiceListing]:
        term = _search_text(keyword)
        params = {**vars(filters), "kind": kind, "term": term, "skill_ids": list(filters.skill_ids)}
        scores = sql.SQL("")
        rating_filter = sql.SQL("")
        completed = sql.SQL("")
        if filters.min_rating is not None or filters.sort == "rating":
            scores = sql.SQL("""LEFT JOIN LATERAL (SELECT avg(r.rating) AS rating FROM public.published_reviews r
                WHERE r.reviewee_id = l.user_id) scores ON true""")
        if filters.min_rating is not None:
            rating_filter = sql.SQL("AND scores.rating >= %(min_rating)s")
        if filters.sort == "completed":
            completed = sql.SQL("""LEFT JOIN LATERAL (SELECT count(*) AS count FROM public.exchange_states e
                WHERE e.status = 'completed' AND (e.sender_id = l.user_id OR e.receiver_id = l.user_id)) completed ON true""")
        with self._connect() as connection:
            return connection.execute(
                sql.SQL("""
                SELECT {columns} FROM public.discoverable_services l JOIN public.skills s ON s.id = l.skill_id
                {scores} {completed}
                WHERE l.archived_at IS NULL AND l.paused_at IS NULL
                  AND (%(exclude_user_id)s::bigint IS NULL OR l.user_id <> %(exclude_user_id)s)
                  AND (%(kind)s::text IS NULL OR l.type = %(kind)s)
                  AND (%(category_id)s::bigint IS NULL OR s.category_id = %(category_id)s)
                  AND (%(city_id)s::bigint IS NULL OR l.city_id = %(city_id)s)
                  AND (cardinality(%(skill_ids)s::bigint[]) = 0 OR l.skill_id = ANY(%(skill_ids)s::bigint[]))
                  AND (%(district_id)s::bigint IS NULL OR EXISTS (SELECT 1 FROM public.profile_details p
                       WHERE p.user_id = l.user_id AND p.show_location AND p.city_id = l.city_id AND p.district_id = %(district_id)s))
                  AND (%(delivery_mode)s::text IS NULL OR l.delivery_mode = %(delivery_mode)s)
                  AND (%(experience_level)s::text IS NULL OR l.experience_level = %(experience_level)s)
                  AND (%(term)s = ''
                       OR strpos(replace(lower(translate(l.description, 'Iİı', 'iii')), chr(775), ''), %(term)s) > 0
                       OR strpos(replace(lower(translate(l.title, 'Iİı', 'iii')), chr(775), ''), %(term)s) > 0
                       OR (s.is_active AND strpos(replace(lower(translate(s.name, 'Iİı', 'iii')), chr(775), ''), %(term)s) > 0))
                  {rating_filter}
                ORDER BY {order} LIMIT %(limit)s OFFSET %(offset)s
                """).format(columns=LISTING_COLUMNS, scores=scores, completed=completed,
                            rating_filter=rating_filter, order=SORT_COLUMNS[filters.sort]),
                params,
            ).fetchall()

    def create(
        self, *, user_id: int, skill_id: int | None, type: ServiceType, description: str,
        title=None, category_id=None, new_category=None, **details
    ) -> ServiceListing:
        with self._connect() as connection:
            if title is not None:
                skill_id = self._custom_skill(connection, user_id, title, category_id, new_category)
            draft = ServiceListing(0, user_id, skill_id, type, description, title=title, **details)
            validate_details(draft)
            listing = connection.execute(
                sql.SQL("""INSERT INTO public.user_services AS l
                    (user_id, skill_id, type, description, delivery_mode, city_id, experience_level, need_priority, title)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING {}""").format(LISTING_COLUMNS),
                (user_id, skill_id, type, description, draft.delivery_mode or "online", draft.city_id,
                 draft.experience_level, draft.need_priority, title),
            ).fetchone()
            if listing is None:
                raise ListingStoreUnavailable
            return listing

    def update_owned(
        self, service_id: int, user_id: int, changes: dict
    ) -> ServiceListing:
        with self._connect() as connection:
            listing = self._get_owned(connection, service_id, user_id)
            if not changes:
                return listing
            changes = changes.copy()
            category_id = changes.pop("category_id", None)
            new_category = changes.pop("new_category", None)
            title = changes.get("title", listing.title)
            if listing.category_status == "pending" and (new_category is not None or "skill_id" in changes
                                                         or category_id not in (None, listing.category_id)):
                raise InvalidListingDetails("Category cannot change while awaiting approval")
            if "skill_id" in changes:
                changes["title"] = None
            elif "title" in changes or category_id is not None or new_category is not None:
                with connection.cursor(row_factory=dict_row) as cursor:
                    previous = cursor.execute("SELECT name, category_id FROM public.skills WHERE id = %s", (listing.skill_id,)).fetchone()
                title = title or previous["name"]
                changes["skill_id"] = self._custom_skill(
                    connection, user_id, title, (category_id or previous["category_id"]) if new_category is None else None,
                    new_category, allow_pending=listing.category_id,
                )
                changes["title"] = title
            draft = replace(listing, **changes)
            if (new_category is not None or listing.category_status == "pending") and len(draft.description.strip()) < 70:
                raise InvalidListingDetails("Kategori onayı için açıklama en az 70 karakter olmalı.")
            validate_details(draft)
            updated = connection.execute(
                sql.SQL("""UPDATE public.user_services AS l
                    SET skill_id = %s, type = %s, description = %s, delivery_mode = %s,
                        city_id = %s, experience_level = %s, need_priority = %s, title = %s,
                        paused_at = CASE WHEN %s THEN COALESCE(paused_at, now()) ELSE NULL END,
                        updated_at = now() WHERE id = %s RETURNING {}""").format(LISTING_COLUMNS),
                (draft.skill_id, draft.type, draft.description, draft.delivery_mode or "online", draft.city_id,
                 draft.experience_level, draft.need_priority, draft.title, bool(draft.paused), service_id),
            ).fetchone()
            if updated is None:
                raise ServiceNotFound
            return updated

    @staticmethod
    def _custom_skill(connection, user_id, title, category_id, new_category, allow_pending=None) -> int:
        with connection.cursor(row_factory=dict_row) as cursor:
            if new_category is not None:
                name = " ".join(new_category.split())
                if not any(ch.isalnum() for ch in name):
                    raise InvalidListingDetails("Category name requires a letter or number")
                cursor.execute("SELECT pg_advisory_xact_lock(hashtextextended('category:' || lower(%s), 0))", (name,))
                category = cursor.execute(
                    "SELECT id, is_active, review_status FROM public.categories WHERE lower(name) = lower(%s) ORDER BY is_active DESC, id LIMIT 1 FOR SHARE", (name,),
                ).fetchone()
                if category is None:
                    cursor.execute("SELECT pg_advisory_xact_lock(hashtextextended('category-proposer:' || %s::text, 0))", (user_id,))
                    count = cursor.execute(
                        "SELECT count(*) AS total FROM public.categories WHERE suggested_by = %s AND review_status = 'pending'",
                        (user_id,),
                    ).fetchone()["total"]
                    if count >= 5:
                        raise InvalidListingDetails("At most five pending category proposals are allowed")
                    category = cursor.execute(
                        """INSERT INTO public.categories (name, slug, is_active, review_status, suggested_by)
                           VALUES (%s, %s, false, 'pending', %s) RETURNING id, is_active, review_status""",
                        (name, f"user-{uuid4().hex}", user_id),
                    ).fetchone()
            else:
                category = cursor.execute("SELECT id, is_active, review_status FROM public.categories WHERE id = %s FOR SHARE", (category_id,)).fetchone()
            if category is None or not (category["is_active"] or category["review_status"] == "pending" and
                                        (new_category is not None or category["id"] == allow_pending)):
                raise InvalidListingDetails("Category is unavailable")
            cursor.execute("SELECT pg_advisory_xact_lock(hashtextextended('skill:' || %s::text || ':' || lower(%s), 0))",
                           (category["id"], title))
            skill = cursor.execute(
                "SELECT id, is_active FROM public.skills WHERE category_id = %s AND lower(name) = lower(%s) ORDER BY is_active DESC, id LIMIT 1",
                (category["id"], title),
            ).fetchone()
            if skill is None:
                skill = cursor.execute(
                    "INSERT INTO public.skills (category_id, name, is_catalogued) VALUES (%s, %s, false) RETURNING id, is_active",
                    (category["id"], title),
                ).fetchone()
            if not skill["is_active"]:
                raise InvalidListingDetails("This title is unavailable in the selected category")
            return skill["id"]

    def delete_owned(self, service_id: int, user_id: int) -> None:
        with self._connect() as connection:
            self._get_owned(connection, service_id, user_id)
            connection.execute(
                """
                UPDATE public.user_services
                SET archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = %s
                """,
                (service_id,),
            )

    @staticmethod
    def _get_owned(
        connection: psycopg.Connection[ServiceListing], service_id: int, user_id: int
    ) -> ServiceListing:
        if not 1 <= service_id < 2**63:
            raise ServiceNotFound
        listing = connection.execute(
            sql.SQL("""SELECT {} FROM public.user_services l
                WHERE id = %s AND archived_at IS NULL FOR UPDATE""").format(LISTING_COLUMNS),
            (service_id,),
        ).fetchone()
        if listing is None:
            raise ServiceNotFound
        if listing.user_id != user_id:
            raise ServiceOwnershipError
        return listing
