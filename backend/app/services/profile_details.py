import logging
import re
from collections.abc import Mapping
from urllib.parse import quote, urlsplit
from uuid import uuid4

import httpx
import psycopg
from psycopg.rows import dict_row

from app.services.database import database_connection

logger = logging.getLogger(__name__)
MAX_AVATAR_BYTES = 3_000_000
IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp"}


class DetailsUnavailable(Exception):
    pass


class InvalidLocation(Exception):
    pass


class AvatarMissing(Exception):
    pass


class SupabaseAvatars:
    def __init__(self, url: str, key: str, bucket: str):
        self.base = url.rstrip("/") + "/storage/v1"
        self.bucket = quote(bucket, safe="")
        self.headers = {"apikey": key}
        if key.count(".") == 2:
            self.headers["Authorization"] = f"Bearer {key}"

    def _request(self, method, path, **kwargs):
        try:
            response = httpx.request(method, self.base + path, headers={**self.headers, **kwargs.pop("headers", {})},
                                     timeout=10, follow_redirects=False, **kwargs)
            if response.status_code == 404 and method == "GET":
                raise AvatarMissing
            response.raise_for_status()
            return response
        except httpx.HTTPError:
            raise DetailsUnavailable from None

    def require_private(self) -> None:
        try:
            bucket = self._request("GET", f"/bucket/{self.bucket}").json()
        except (AvatarMissing, ValueError):
            raise DetailsUnavailable from None
        if not isinstance(bucket, dict) or bucket.get("public") is not False:
            raise DetailsUnavailable

    def put(self, key: str, image: bytes, media_type: str) -> None:
        self._request("POST", f"/object/{self.bucket}/{quote(key, safe='/')}", content=image,
                      headers={"Content-Type": media_type})

    def get(self, key: str) -> tuple[bytes, str]:
        response = self._request("GET", f"/object/authenticated/{self.bucket}/{quote(key, safe='/')}")
        media_type = response.headers.get("Content-Type", "").split(";", 1)[0]
        if media_type not in IMAGE_TYPES or len(response.content) > MAX_AVATAR_BYTES:
            raise DetailsUnavailable
        return response.content, media_type

    def remove(self, key: str) -> None:
        self._request("DELETE", f"/object/{self.bucket}", json={"prefixes": [key]})


def configured_avatars(settings: Mapping[str, str | None]) -> SupabaseAvatars | None:
    url, key, bucket = (settings.get(name) for name in
                        ("SUPABASE_URL", "SUPABASE_STORAGE_KEY", "SUPABASE_AVATAR_BUCKET"))
    if not (url and key and bucket):
        return None
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or parsed.path.rstrip("/") or parsed.query or parsed.fragment
            or not re.fullmatch(r"[a-zA-Z0-9_-]+", bucket)):
        raise ValueError("Invalid Supabase avatar storage configuration")
    return SupabaseAvatars(url, key, bucket)


class ProfileDetails:
    def __init__(self, database_url: str, avatars: SupabaseAvatars | None):
        self.url = database_url
        self.avatars = avatars

    def _connection(self):
        return database_connection(self.url, row_factory=dict_row, connect_timeout=5)

    def districts(self, city_id: int) -> list[dict]:
        try:
            with self._connection() as connection:
                return connection.execute(
                    """SELECT d.id, d.city_id, d.name FROM public.districts d JOIN public.cities c ON c.id = d.city_id
                       WHERE d.city_id = %s AND d.is_active AND c.is_active ORDER BY d.name, d.id""", (city_id,)
                ).fetchall()
        except psycopg.Error:
            raise DetailsUnavailable from None

    def get(self, user_id: int) -> dict:
        try:
            with self._connection() as connection:
                return connection.execute(
                    "SELECT * FROM public.profile_details WHERE user_id = %s", (user_id,)
                ).fetchone() or {"city_id": None, "district_id": None, "avatar_key": None}
        except psycopg.Error:
            raise DetailsUnavailable from None

    def update_location(self, user_id: int, city_id: int | None, district_id: int | None) -> None:
        try:
            with self._connection() as connection:
                if (city_id is not None and connection.execute(
                    "SELECT 1 FROM public.cities WHERE id = %s AND is_active", (city_id,)
                ).fetchone() is None) or (district_id is not None and connection.execute(
                    "SELECT 1 FROM public.districts WHERE id = %s AND city_id = %s AND is_active", (district_id, city_id)
                ).fetchone() is None):
                    raise InvalidLocation
                connection.execute(
                    """INSERT INTO public.profile_details (user_id, city_id, district_id) VALUES (%s, %s, %s)
                       ON CONFLICT (user_id) DO UPDATE SET city_id = EXCLUDED.city_id, district_id = EXCLUDED.district_id""",
                    (user_id, city_id, district_id),
                )
        except psycopg.Error:
            raise DetailsUnavailable from None

    def _storage(self) -> SupabaseAvatars:
        if self.avatars is None:
            raise DetailsUnavailable
        return self.avatars

    def avatar(self, user_id: int) -> tuple[bytes, str]:
        key = self.get(user_id)["avatar_key"]
        if not key:
            raise AvatarMissing
        return self._storage().get(key)

    def replace_avatar(self, user_id: int, image: bytes, media_type: str) -> None:
        storage = self._storage()
        key = f"{user_id}/{uuid4().hex}"
        storage.put(key, image, media_type)
        try:
            old = self._set_avatar(user_id, key)
        except DetailsUnavailable:
            self._cleanup(key)
            raise
        self._cleanup(old)

    def delete_avatar(self, user_id: int) -> None:
        self._storage()
        self._cleanup(self._set_avatar(user_id, None))

    def _set_avatar(self, user_id: int, key: str | None) -> str | None:
        try:
            with self._connection() as connection:
                connection.execute("INSERT INTO public.profile_details (user_id) VALUES (%s) ON CONFLICT DO NOTHING", (user_id,))
                old = connection.execute("SELECT avatar_key FROM public.profile_details WHERE user_id = %s FOR UPDATE", (user_id,)).fetchone()
                connection.execute("UPDATE public.profile_details SET avatar_key = %s WHERE user_id = %s", (key, user_id))
                return old["avatar_key"]
        except psycopg.Error:
            raise DetailsUnavailable from None

    def _cleanup(self, key: str | None) -> None:
        if key:
            try:
                self._storage().remove(key)
            except DetailsUnavailable:
                logger.warning("Unused profile image could not be removed from Storage")
