import psycopg

from app.models.service import Skill


class SkillCatalogUnavailable(Exception):
    pass


class PostgresSkillCatalog:
    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def list_skills(self) -> tuple[Skill, ...]:
        try:
            with psycopg.connect(self._database_url, connect_timeout=10) as connection:
                rows = connection.execute(
                    "SELECT id, name FROM public.skills WHERE is_active ORDER BY id"
                ).fetchall()
        except psycopg.Error:
            raise SkillCatalogUnavailable from None
        return tuple(Skill(id=skill_id, name=name) for skill_id, name in rows)
