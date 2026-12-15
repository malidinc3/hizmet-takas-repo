from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.rows import RowFactory, tuple_row
from psycopg_pool import ConnectionPool


class PostgresDatabase:
    def __init__(self, database_url: str) -> None:
        self._url = database_url
        self._pool: ConnectionPool | None = None

    @contextmanager
    def lifespan(self) -> Iterator[None]:
        with ConnectionPool(
            self._url, kwargs={"connect_timeout": 10}, min_size=2, max_size=8,
            timeout=3, open=False,
        ) as pool:
            self._pool = pool
            try:
                yield
            finally:
                self._pool = None

    @contextmanager
    def connection(self, row_factory: RowFactory = tuple_row) -> Iterator[psycopg.Connection]:
        if self._pool is None:
            with psycopg.connect(self._url, connect_timeout=10, row_factory=row_factory) as connection:
                yield connection
            return
        with self._pool.connection() as connection:
            previous_factory = connection.row_factory
            connection.row_factory = row_factory
            try:
                yield connection
            finally:
                connection.row_factory = previous_factory
