from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row
from app.services.database import database_connection


class CommunicationUnavailable(Exception):
    pass


class CommunicationNotFound(Exception):
    pass


class CommunicationForbidden(Exception):
    pass


class Communication:
    def __init__(self, database_url: str):
        self.url = database_url

    @contextmanager
    def connection(self):
        try:
            with database_connection(self.url, row_factory=dict_row, connect_timeout=5) as connection:
                yield connection
        except psycopg.errors.ForeignKeyViolation:
            raise CommunicationNotFound from None
        except psycopg.Error:
            raise CommunicationUnavailable from None

    @staticmethod
    def require_contact(connection, actor: int, other: int) -> None:
        if connection.execute(
            "SELECT 1 FROM public.users WHERE id IN (%s, %s) AND status = 'closed'", (actor, other)
        ).fetchone():
            raise CommunicationForbidden
        if actor == other or connection.execute(
            """SELECT 1 FROM public.user_blocks WHERE (blocker_id, blocked_id) IN ((%s, %s), (%s, %s))""",
            (actor, other, other, actor),
        ).fetchone():
            raise CommunicationForbidden

    def start(self, actor, other):
        with self.connection() as connection:
            return self._start(connection, actor, other)

    def _start(self, connection, actor, other):
        self.require_contact(connection, actor, other)
        return connection.execute(
            """INSERT INTO public.conversations (user_a_id, user_b_id) VALUES (%s, %s)
               ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET user_a_id = EXCLUDED.user_a_id
               RETURNING id, user_a_id, user_b_id, created_at""", tuple(sorted((actor, other))),
        ).fetchone()

    def send_exchange_message(self, actor, exchange_id, body):
        with self.connection() as connection:
            exchange = connection.execute(
                """SELECT sender_id, receiver_id FROM public.exchanges
                   WHERE id = %s AND %s IN (sender_id, receiver_id)""", (exchange_id, actor),
            ).fetchone()
            if not exchange:
                raise CommunicationNotFound
            other = exchange["receiver_id"] if actor == exchange["sender_id"] else exchange["sender_id"]
            conversation = self._start(connection, actor, other)
            return connection.execute(
                """INSERT INTO public.messages (conversation_id, sender_id, recipient_id, body, exchange_id)
                   VALUES (%s, %s, %s, %s, %s)
                   RETURNING id, conversation_id, sender_id, recipient_id, body, created_at, exchange_id""",
                (conversation["id"], actor, other, body, exchange_id),
            ).fetchone()

    def conversations(self, actor, limit, before, include_preview=False):
        with self.connection() as connection:
            if include_preview:
                return connection.execute(
                    """SELECT c.id, c.user_a_id, c.user_b_id, c.created_at, u.name,
                              CASE WHEN p.avatar_key IS NOT NULL THEN '/users/' || u.id || '/avatar' END AS avatar_url,
                              latest.body AS last_message, latest.created_at AS last_message_at,
                              latest.exchange_id AS last_exchange_id
                       FROM public.conversations c
                       JOIN public.users u ON u.id = CASE WHEN c.user_a_id = %(actor)s
                                                         THEN c.user_b_id ELSE c.user_a_id END
                       LEFT JOIN public.profile_details p ON p.user_id = u.id
                       LEFT JOIN LATERAL (
                           SELECT body, created_at, exchange_id FROM public.messages
                           WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1
                       ) latest ON true
                       WHERE %(actor)s IN (c.user_a_id, c.user_b_id)
                         AND (%(before)s::bigint IS NULL OR c.id < %(before)s)
                       ORDER BY c.id DESC LIMIT %(limit)s""",
                    {"actor": actor, "before": before, "limit": limit},
                ).fetchall()
            return connection.execute(
                """SELECT id, user_a_id, user_b_id, created_at FROM public.conversations
                   WHERE %s IN (user_a_id, user_b_id) AND (%s::bigint IS NULL OR id < %s) ORDER BY id DESC LIMIT %s""",
                (actor, before, before, limit),
            ).fetchall()

    @staticmethod
    def conversation(connection, actor, conversation_id):
        row = connection.execute(
            "SELECT user_a_id, user_b_id FROM public.conversations WHERE id = %s AND %s IN (user_a_id, user_b_id)",
            (conversation_id, actor),
        ).fetchone()
        if not row:
            raise CommunicationNotFound
        return row["user_b_id"] if row["user_a_id"] == actor else row["user_a_id"]

    def messages(self, actor, conversation_id, limit, before):
        with self.connection() as connection:
            self.conversation(connection, actor, conversation_id)
            return connection.execute(
                """SELECT id, sender_id, recipient_id, body, created_at, exchange_id,
                          image_key IS NOT NULL AS has_image FROM public.messages
                   WHERE conversation_id = %s AND (%s::bigint IS NULL OR id < %s) ORDER BY id DESC LIMIT %s""",
                (conversation_id, before, before, limit),
            ).fetchall()

    def image_key(self, actor, conversation_id, message_id):
        with self.connection() as connection:
            row = connection.execute(
                """SELECT image_key FROM public.messages WHERE id = %s AND conversation_id = %s
                   AND %s IN (sender_id, recipient_id) AND image_key IS NOT NULL""",
                (message_id, conversation_id, actor),
            ).fetchone()
            if not row:
                raise CommunicationNotFound
            return row["image_key"]

    def check_contact(self, actor, conversation_id):
        with self.connection() as connection:
            self.require_contact(connection, actor, self.conversation(connection, actor, conversation_id))

    def send(self, actor, conversation_id, body, image_key=None):
        with self.connection() as connection:
            recipient = self.conversation(connection, actor, conversation_id)
            self.require_contact(connection, actor, recipient)
            return connection.execute(
                """INSERT INTO public.messages (conversation_id, sender_id, recipient_id, body, image_key)
                   VALUES (%s, %s, %s, %s, %s)
                   RETURNING id, sender_id, recipient_id, body, created_at, image_key IS NOT NULL AS has_image""",
                (conversation_id, actor, recipient, body, image_key),
            ).fetchone()

    def unread_counts(self, actor):
        with self.connection() as connection:
            return connection.execute(
                """SELECT count(*) AS notifications,
                   (SELECT count(message_id) FROM public.notifications
                    WHERE recipient_id = %s AND read_at IS NULL) AS messages
                   FROM public.visible_notifications WHERE recipient_id = %s AND read_at IS NULL""",
                (actor, actor),
            ).fetchone()

    def read_conversation(self, actor, conversation_id, through_id):
        with self.connection() as connection:
            self.conversation(connection, actor, conversation_id)
            connection.execute(
                """UPDATE public.notifications n SET read_at = now()
                   FROM public.messages m WHERE n.message_id = m.id
                   AND n.recipient_id = %s AND n.read_at IS NULL
                   AND m.conversation_id = %s AND m.id <= %s""",
                (actor, conversation_id, through_id),
            )

    def notifications(self, actor, limit, before, unread):
        with self.connection() as connection:
            return connection.execute(
                """SELECT n.id, n.kind, n.exchange_id, n.message_id, n.created_at, n.read_at, m.conversation_id,
                          m.exchange_id AS message_exchange_id
                   FROM public.visible_notifications n LEFT JOIN public.messages m ON m.id = n.message_id
                   WHERE n.recipient_id = %s AND (%s::bigint IS NULL OR n.id < %s) AND (NOT %s OR n.read_at IS NULL)
                   ORDER BY n.id DESC LIMIT %s""", (actor, before, before, unread, limit),
            ).fetchall()

    def mark_read(self, actor, notification_id):
        with self.connection() as connection:
            row = connection.execute(
                """UPDATE public.notifications SET read_at = COALESCE(read_at, now())
                   WHERE id = %s AND recipient_id = %s RETURNING id, read_at""", (notification_id, actor),
            ).fetchone()
            if not row:
                raise CommunicationNotFound
            return row

    def blocks(self, actor):
        with self.connection() as connection:
            return connection.execute(
                "SELECT blocked_id, created_at FROM public.user_blocks WHERE blocker_id = %s ORDER BY blocked_id", (actor,)
            ).fetchall()

    def block(self, actor, other, active):
        if actor == other:
            raise CommunicationForbidden
        with self.connection() as connection:
            if active:
                connection.execute("INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", (actor, other))
            else:
                connection.execute("DELETE FROM public.user_blocks WHERE blocker_id = %s AND blocked_id = %s", (actor, other))

    def report(self, actor, data):
        with self.connection() as connection:
            if data.target_message_id is not None and not connection.execute(
                "SELECT 1 FROM public.messages WHERE id = %s AND %s IN (sender_id, recipient_id)",
                (data.target_message_id, actor),
            ).fetchone():
                raise CommunicationNotFound
            return connection.execute(
                """INSERT INTO public.reports (reporter_id, target_user_id, target_service_id, target_message_id, reason_code, details)
                   VALUES (%s, %s, %s, %s, %s, %s) RETURNING id, status, created_at""",
                (actor, data.target_user_id, data.target_service_id, data.target_message_id, data.reason_code, data.details),
            ).fetchone()

    @staticmethod
    def _require_moderator(connection, actor):
        if not connection.execute(
            """SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
               WHERE ur.user_id = %s AND r.code IN ('moderator', 'admin')""", (actor,),
        ).fetchone():
            raise CommunicationForbidden

    def reports(self, actor, limit, before):
        with self.connection() as connection:
            self._require_moderator(connection, actor)
            return connection.execute(
                "SELECT * FROM public.reports WHERE (%s::bigint IS NULL OR id < %s) ORDER BY id DESC LIMIT %s",
                (before, before, limit),
            ).fetchall()

    def resolve(self, actor, report_id, decision, reason):
        with self.connection() as connection:
            self._require_moderator(connection, actor)
            updated = connection.execute(
                "UPDATE public.reports SET status = %s WHERE id = %s AND status = 'open' RETURNING id, status",
                (decision, report_id),
            ).fetchone()
            if not updated:
                raise CommunicationNotFound
            connection.execute(
                "INSERT INTO public.moderation_actions (report_id, actor_user_id, action_type, reason) VALUES (%s, %s, %s, %s)",
                (report_id, actor, decision, reason),
            )
            return updated
