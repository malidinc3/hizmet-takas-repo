import os
from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import class_row

from app.models.profile import Profile
from app.services.database import database_connection
from app.services.profile_repository import EmailAlreadyExists, ProfileStoreUnavailable

LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost"}
MAX_PROFILE_ID = (1 << 63) - 1


def is_local_database(database_url: str) -> bool:
    try:
        settings = conninfo_to_dict(database_url)
    except psycopg.ProgrammingError:
        return False

    hostaddr = settings.get("hostaddr", os.getenv("PGHOSTADDR", ""))
    return (
        settings.get("host") in LOOPBACK_HOSTS
        and (not hostaddr or hostaddr in {"127.0.0.1", "::1"})
        and not settings.get("service", os.getenv("PGSERVICE"))
    )


class PostgresProfileRepository:
    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    @contextmanager
    def _connect(self) -> Iterator[psycopg.Connection[Profile]]:
        try:
            with database_connection(
                self._database_url, connect_timeout=10, row_factory=class_row(Profile)
            ) as connection:
                yield connection
        except psycopg.Error:
            raise ProfileStoreUnavailable from None

    def create(self, *, name: str, email: str, bio: str | None) -> Profile:
        with self._connect() as connection:
            profile = self._insert_profile(connection, name, email, bio)
            if profile is None:
                raise EmailAlreadyExists
            return profile

    def get(self, profile_id: int) -> Profile | None:
        if not 1 <= profile_id <= MAX_PROFILE_ID:
            return None
        with self._connect() as connection:
            return connection.execute(
                "SELECT id, name, email, bio FROM public.users WHERE id = %s",
                (profile_id,),
            ).fetchone()

    def update(self, profile_id: int, changes: dict[str, str | None]) -> Profile | None:
        if not changes:
            return self.get(profile_id)
        if not 1 <= profile_id <= MAX_PROFILE_ID:
            return None
        with self._connect() as connection:
            return connection.execute(
                """
                UPDATE public.users
                SET name = COALESCE(%s, name),
                    bio = CASE WHEN %s THEN %s ELSE bio END,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = %s AND status <> 'closed'
                RETURNING id, name, email, bio
                """,
                (changes.get("name"), "bio" in changes, changes.get("bio"), profile_id),
            ).fetchone()

    def get_or_create_demo(self, *, name: str, email: str, bio: str) -> Profile:
        with self._connect() as connection:
            profile = self._insert_profile(connection, name, email, bio)
            if profile is None:
                profile = connection.execute(
                    "SELECT id, name, email, bio FROM public.users WHERE email = %s",
                    (email,),
                ).fetchone()
            if profile is None:
                raise ProfileStoreUnavailable
            return profile

    @staticmethod
    def _insert_profile(
        connection: psycopg.Connection[Profile], name: str, email: str, bio: str | None
    ) -> Profile | None:
        return connection.execute(
            """
            INSERT INTO public.users (name, email, bio)
            VALUES (%s, %s, %s)
            ON CONFLICT (email) DO NOTHING
            RETURNING id, name, email, bio
            """,
            (name, email, bio),
        ).fetchone()
