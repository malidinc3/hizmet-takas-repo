from collections.abc import Iterator
from contextlib import contextmanager
from itertools import islice

import psycopg
from psycopg.rows import class_row

from app.models.service import ServiceListing, ServiceType, Skill
from app.services.database import PostgresDatabase
from app.services.service_repository import ServiceNotFound, ServiceOwnershipError, _search_text
from app.services.skill_catalog import PostgresSkillCatalog


class ListingStoreUnavailable(Exception):
    pass


class PostgresListingRepository:
    def __init__(self, database: PostgresDatabase) -> None:
        self._database = database
        self._catalog = PostgresSkillCatalog(database)

    @contextmanager
    def _connect(self) -> Iterator[psycopg.Connection[ServiceListing]]:
        try:
            with self._database.connection(class_row(ServiceListing)) as connection:
                yield connection
        except psycopg.Error:
            raise ListingStoreUnavailable from None

    def list_skills(self) -> tuple[Skill, ...]:
        return self._catalog.list_skills()

    def list_for_user(self, user_id: int) -> list[ServiceListing]:
        with self._connect() as connection:
            return connection.execute(
                """
                SELECT id, user_id, skill_id, type, description FROM public.user_services
                WHERE user_id = %s AND archived_at IS NULL ORDER BY id
                """,
                (user_id,),
            ).fetchall()

    def search(
        self, keyword: str, kind: ServiceType | None, *, limit: int | None = None, offset: int = 0
    ) -> list[ServiceListing]:
        term = _search_text(keyword)
        base = """
            SELECT id, user_id, skill_id, type, description FROM public.user_services
            WHERE archived_at IS NULL AND (%s::text IS NULL OR type = %s)
        """
        if not term:
            with self._connect() as connection:
                return connection.execute(
                    base + "ORDER BY id LIMIT %s OFFSET %s", (kind, kind, limit, offset)
                ).fetchall()

        skills = {skill.id for skill in self.list_skills() if term in _search_text(skill.name)}
        # PostgreSQL only prefilters ASCII text. Python remains authoritative for Unicode.
        query = base + """
            AND (skill_id = ANY(%s::bigint[])
                 OR description COLLATE "C" ~ '[^ -~]'
                 OR strpos(lower(description COLLATE "C"), %s) > 0)
            ORDER BY id
        """
        parameters = (kind, kind, sorted(skills), term if term.isascii() else None)
        with self._connect() as connection:
            cursor_name = "listing_search" if limit is not None else None
            with connection.cursor(name=cursor_name) as cursor:
                cursor.execute(query, parameters)
                matches = (
                    listing for listing in cursor
                    if listing.skill_id in skills or term in _search_text(listing.description)
                )
                return list(islice(matches, offset, None if limit is None else offset + limit))

    def create(
        self, *, user_id: int, skill_id: int, type: ServiceType, description: str
    ) -> ServiceListing:
        with self._connect() as connection:
            listing = connection.execute(
                """
                INSERT INTO public.user_services (user_id, skill_id, type, description)
                VALUES (%s, %s, %s, %s)
                RETURNING id, user_id, skill_id, type, description
                """,
                (user_id, skill_id, type, description),
            ).fetchone()
            if listing is None:
                raise ListingStoreUnavailable
            return listing

    def update_owned(
        self, service_id: int, user_id: int, changes: dict[str, int | str]
    ) -> ServiceListing:
        with self._connect() as connection:
            listing = self._get_owned(connection, service_id, user_id)
            if not changes:
                return listing
            updated = connection.execute(
                """
                UPDATE public.user_services
                SET skill_id = COALESCE(%s, skill_id), type = COALESCE(%s, type),
                    description = COALESCE(%s, description), updated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id, user_id, skill_id, type, description
                """,
                (changes.get("skill_id"), changes.get("type"), changes.get("description"), service_id),
            ).fetchone()
            if updated is None:
                raise ServiceNotFound
            return updated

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
            """
            SELECT id, user_id, skill_id, type, description FROM public.user_services
            WHERE id = %s AND archived_at IS NULL FOR UPDATE
            """,
            (service_id,),
        ).fetchone()
        if listing is None:
            raise ServiceNotFound
        if listing.user_id != user_id:
            raise ServiceOwnershipError
        return listing
