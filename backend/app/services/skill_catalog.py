import psycopg

from app.models.service import Skill
from app.services.database import PostgresDatabase


class SkillCatalogUnavailable(Exception):
    pass


class PostgresSkillCatalog:
    def __init__(self, database: PostgresDatabase) -> None:
        self._database = database

    def list_skills(self) -> tuple[Skill, ...]:
        try:
            with self._database.connection() as connection:
                rows = connection.execute(
                    "SELECT id, name FROM public.skills WHERE is_active ORDER BY id"
                ).fetchall()
        except psycopg.Error:
            raise SkillCatalogUnavailable from None
        return tuple(Skill(id=skill_id, name=name) for skill_id, name in rows)
