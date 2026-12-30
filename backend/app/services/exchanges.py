from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row

from app.services.database import database_connection
from app.schemas.exchange import ExchangeAction, ExchangeCreate, ExchangeRead, Match, ReviewCreate, ReviewRead
from app.services.match_candidates import REVIEWED_CANDIDATES, USER_CANDIDATES
from app.services.semantic_matching import score_candidates, snapshot_key


class ExchangeNotFound(Exception):
    pass


class ExchangeForbidden(Exception):
    pass


class ExchangeConflict(Exception):
    pass


class ExchangeStoreUnavailable(Exception):
    pass


EXCHANGE_QUERY = """
    SELECT e.id, e.sender_id, e.receiver_id, e.offered_service_id, e.requested_service_id,
           e.terms, e.message, e.status,
           EXISTS (SELECT 1 FROM public.exchange_confirmations c
                   WHERE c.exchange_id = e.id AND c.user_id = e.sender_id) AS sender_confirmed,
           EXISTS (SELECT 1 FROM public.exchange_confirmations c
                   WHERE c.exchange_id = e.id AND c.user_id = e.receiver_id) AS receiver_confirmed
    FROM public.exchange_states e
"""


class ExchangeService:
    def __init__(self, database_url: str, *, matching_mode: str = "exact") -> None:
        if matching_mode not in {"exact", "hybrid", "reviewed"}:
            raise ValueError("MATCHING_MODE must be exact, hybrid or reviewed")
        self._matching_mode = matching_mode
        self._database_url = database_url

    @contextmanager
    def _connect(self) -> Iterator[psycopg.Connection]:
        try:
            with database_connection(self._database_url, connect_timeout=10, row_factory=dict_row) as connection:
                yield connection
        except (psycopg.errors.UniqueViolation, psycopg.errors.ForeignKeyViolation,
                psycopg.errors.CheckViolation):
            raise ExchangeConflict from None
        except psycopg.Error:
            raise ExchangeStoreUnavailable from None

    def create(self, actor: int, data: ExchangeCreate) -> ExchangeRead:
        if actor == data.receiver_id:
            raise ExchangeConflict
        with self._connect() as connection:
            if connection.execute(
                "SELECT 1 FROM public.user_blocks WHERE (blocker_id, blocked_id) IN ((%s, %s), (%s, %s))",
                (actor, data.receiver_id, data.receiver_id, actor),
            ).fetchone():
                raise ExchangeForbidden
            row = connection.execute(
                """
                INSERT INTO public.exchanges
                    (sender_id, receiver_id, offered_service_id, requested_service_id, terms, message)
                VALUES (%s, %s, %s, %s, %s, %s) RETURNING id
                """,
                (actor, data.receiver_id, data.offered_service_id, data.requested_service_id,
                 data.terms, data.message),
            ).fetchone()
            return self._get(connection, actor, row["id"])

    def list_for_user(self, actor: int) -> list[ExchangeRead]:
        with self._connect() as connection:
            rows = connection.execute(
                EXCHANGE_QUERY + "WHERE e.sender_id = %s OR e.receiver_id = %s ORDER BY e.id DESC",
                (actor, actor),
            )
            return [ExchangeRead.model_validate(row) for row in rows]

    def get(self, actor: int, exchange_id: int) -> ExchangeRead:
        with self._connect() as connection:
            return self._get(connection, actor, exchange_id)

    def details(self, actor: int, exchange_id: int):
        with self._connect() as connection:
            proposal = self._get(connection, actor, exchange_id)
            listings = connection.execute(
                """SELECT l.id, u.name AS owner, COALESCE(l.title, s.name) AS title,
                          l.description, l.delivery_mode, c.name AS city
                   FROM public.user_services l
                   JOIN public.users u ON u.id = l.user_id
                   JOIN public.skills s ON s.id = l.skill_id
                   LEFT JOIN public.cities c ON c.id = l.city_id
                   WHERE l.id IN (%s, %s)""",
                (proposal.offered_service_id, proposal.requested_service_id),
            ).fetchall()
            by_id = {row["id"]: row for row in listings}
            return {
                **proposal.model_dump(),
                "offered": by_id[proposal.offered_service_id],
                "requested": by_id[proposal.requested_service_id],
            }

    def act(self, actor: int, exchange_id: int, action: ExchangeAction) -> ExchangeRead:
        with self._connect() as connection:
            proposal = self._get(connection, actor, exchange_id, lock=True)
            if action == "complete":
                if proposal.status not in {"accepted", "completed"}:
                    raise ExchangeConflict
                connection.execute(
                    """
                    INSERT INTO public.exchange_confirmations (exchange_id, user_id)
                    VALUES (%s, %s) ON CONFLICT (exchange_id, user_id) DO NOTHING
                    """,
                    (exchange_id, actor),
                )
            else:
                authorized_actor = proposal.sender_id if action == "cancel" else proposal.receiver_id
                if actor != authorized_actor:
                    raise ExchangeForbidden
                if proposal.status != "pending":
                    raise ExchangeConflict
                decision = {"accept": "accepted", "reject": "rejected", "cancel": "cancelled"}[action]
                connection.execute(
                    """
                    INSERT INTO public.exchange_status_history (exchange_id, status, changed_by_user_id)
                    VALUES (%s, %s, %s)
                    """,
                    (exchange_id, decision, actor),
                )
            return self._get(connection, actor, exchange_id)

    def review(self, actor: int, exchange_id: int, data: ReviewCreate) -> ReviewRead:
        with self._connect() as connection:
            proposal = self._get(connection, actor, exchange_id, lock=True)
            if proposal.status != "completed":
                raise ExchangeConflict
            row = connection.execute(
                """
                INSERT INTO public.reviews (exchange_id, reviewer_id, rating, comment)
                VALUES (%s, %s, %s, %s)
                RETURNING id, exchange_id, reviewer_id, rating, comment
                """,
                (exchange_id, actor, data.rating, data.comment),
            ).fetchone()
            reviewee = proposal.receiver_id if actor == proposal.sender_id else proposal.sender_id
            connection.execute(
                """INSERT INTO public.notifications (recipient_id, kind, exchange_id)
                   VALUES (%s, 'review_received', %s)""",
                (reviewee, exchange_id),
            )
            return ReviewRead.model_validate({**row, "reviewee_id": reviewee})

    def published_reviews(self, user_id: int) -> list[ReviewRead]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT id, exchange_id, reviewer_id, reviewee_id, rating, comment
                FROM public.published_reviews WHERE reviewee_id = %s ORDER BY id DESC
                """,
                (user_id,),
            )
            return [ReviewRead.model_validate(row) for row in rows]

    def matches(self, actor: int, *, diagnostics: dict[str, str] | None = None) -> list[Match]:
        if diagnostics is not None:
            diagnostics["mode"] = self._matching_mode
        if self._matching_mode in {"hybrid", "reviewed"}:
            with self._connect() as connection:
                connection.execute("SET TRANSACTION READ ONLY")
                connection.execute("SET LOCAL statement_timeout = '10s'")
                if self._matching_mode == "reviewed":
                    rows = []
                    for row in connection.execute(REVIEWED_CANDIDATES, (actor,)):
                        approved_key = row.pop("approved_key")
                        if snapshot_key(row) == approved_key:
                            rows.append(row)
                else:
                    rows = connection.execute(USER_CANDIDATES, (actor, 500)).fetchall()
            # Release the connection before CPU inference.
            scored = score_candidates(rows, include_catalog=self._matching_mode == "hybrid")
            cards = [c for c in scored if c["bucket"] in {"ready", "catalog"}]
            if diagnostics is not None:
                diagnostics["candidates"] = str(len(rows))
                diagnostics["ready"] = str(sum(c["bucket"] == "ready" for c in cards))
                if any(c["bucket"] == "catalog" for c in cards):
                    diagnostics["catalog"] = str(sum(c["bucket"] == "catalog" for c in cards))
                reasons = sorted({
                    leg["reason"] for card in scored for leg in card["legs"] if leg["reason"]
                })
                diagnostics["reasons"] = ",".join(reasons) or "none"
            return [
                Match(user_id=card["user_id"], offered_service_id=card["offers"][0],
                      suggested_exchange_service_id=card["offers"][1],
                      match_score=None if card["bucket"] == "catalog" else round(card["total"] / 100, 6),
                      match_source="catalog" if card["bucket"] == "catalog" else None,
                      reason=("İki tarafın seçtiği hizmetler karşılıklı olarak örtüşüyor. "
                              "Açıklamalar belirsiz olabilir. Tekliften önce hizmetin kapsamını mesajla doğrula."
                              if card["bucket"] == "catalog" else card["reason"]))
                for card in cards
            ][:100]
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT DISTINCT candidate.user_id, candidate.id AS offered_service_id,
                       own_offer.id AS suggested_exchange_service_id
                FROM public.discoverable_services candidate
                JOIN public.discoverable_services own_offer
                  ON own_offer.user_id = %s AND own_offer.type = 'offered'
                 AND own_offer.archived_at IS NULL AND own_offer.paused_at IS NULL
                WHERE candidate.type = 'offered' AND candidate.archived_at IS NULL AND candidate.paused_at IS NULL
                  AND candidate.user_id <> own_offer.user_id
                  AND NOT EXISTS (SELECT 1 FROM public.user_blocks b WHERE (b.blocker_id, b.blocked_id)
                      IN ((candidate.user_id, own_offer.user_id), (own_offer.user_id, candidate.user_id)))
                  AND EXISTS (
                      SELECT 1 FROM public.discoverable_services wanted
                      WHERE wanted.user_id = own_offer.user_id AND wanted.type = 'wanted'
                        AND wanted.skill_id = candidate.skill_id AND wanted.archived_at IS NULL AND wanted.paused_at IS NULL
                  )
                  AND EXISTS (
                      SELECT 1 FROM public.discoverable_services wanted
                      WHERE wanted.user_id = candidate.user_id AND wanted.type = 'wanted'
                        AND wanted.skill_id = own_offer.skill_id AND wanted.archived_at IS NULL AND wanted.paused_at IS NULL
                  )
                ORDER BY candidate.user_id, offered_service_id, suggested_exchange_service_id
                LIMIT 100
                """,
                (actor,),
            )
            return [Match.model_validate(row) for row in rows]

    @staticmethod
    def _get(
        connection: psycopg.Connection, actor: int, exchange_id: int, *, lock: bool = False
    ) -> ExchangeRead:
        if lock:
            connection.execute(
                "SELECT id FROM public.exchanges WHERE id = %s FOR UPDATE", (exchange_id,)
            )
        row = connection.execute(EXCHANGE_QUERY + "WHERE e.id = %s", (exchange_id,)).fetchone()
        if row is None:
            raise ExchangeNotFound
        if actor not in (row["sender_id"], row["receiver_id"]):
            raise ExchangeForbidden
        return ExchangeRead.model_validate(row)
