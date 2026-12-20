from contextlib import contextmanager

import psycopg


@contextmanager
def database_connection(url: str, **options):
    with psycopg.connect(url, **options) as connection:
        connection.execute(
            "SELECT set_config('statement_timeout', '5s', true), set_config('lock_timeout', '2s', true)"
        )
        yield connection
