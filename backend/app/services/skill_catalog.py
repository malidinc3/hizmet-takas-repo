import psycopg

from app.services.database import database_connection
from app.models.service import Category, City, Skill


class SkillCatalogUnavailable(Exception):
    pass


class PostgresSkillCatalog:
    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def list_skills(self) -> tuple[Skill, ...]:
        rows = self._read("""SELECT s.id, s.name, s.category_id FROM public.skills s
                              JOIN public.categories c ON c.id = s.category_id
                              WHERE s.is_active AND s.is_catalogued AND c.is_active
                                AND c.review_status = 'approved' ORDER BY s.id""")
        return tuple(Skill(*row) for row in rows)

    def list_categories(self) -> tuple[Category, ...]:
        rows = self._read("SELECT id, name, slug FROM public.categories WHERE is_active ORDER BY id")
        return tuple(Category(*row) for row in rows)

    def list_cities(self) -> tuple[City, ...]:
        rows = self._read("SELECT id, name, code FROM public.cities WHERE is_active ORDER BY name, id")
        return tuple(City(*row) for row in rows)

    def _read(self, query: str):
        try:
            with database_connection(self._database_url, connect_timeout=10) as connection:
                return connection.execute(query).fetchall()
        except psycopg.Error:
            raise SkillCatalogUnavailable from None
