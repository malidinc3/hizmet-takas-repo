from asyncio import timeout
from time import monotonic

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.services.profile_details import MAX_AVATAR_BYTES

BODY_LIMIT = 32 * 1024
URL_LIMIT = 8 * 1024
WRITE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})
MAX_ACTIVE_REQUESTS = 32
WRITES_PER_MINUTE = 60
TRACKED_CLIENTS = 4096


class RequestLimits:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app
        self.active = 0
        self.window = 0
        self.writes: dict[str, int] = {}

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def reject(status: int, detail: str, retry: int | None = None) -> None:
            headers = {"Retry-After": str(retry)} if retry is not None else None
            await JSONResponse({"detail": detail}, status, headers=headers)(scope, receive, send)

        path, method = scope["path"], scope["method"]
        if len(scope.get("raw_path") or path.encode("utf-8")) + len(scope["query_string"]) > URL_LIMIT:
            await reject(414, "Request URL exceeds 8 KiB")
            return

        if path == "/health" and method == "GET":
            await self.app(scope, receive, send)
            return
        if self.active >= MAX_ACTIVE_REQUESTS:
            await reject(503, "Server is busy", 1)
            return

        write = method in WRITE_METHODS
        if write:
            now = int(monotonic())
            window = now // 60
            if self.window != window:
                self.window = window
                self.writes.clear()
            client = (scope.get("client") or ("unknown", 0))[0]
            count = self.writes.get(client, 0)
            if count >= WRITES_PER_MINUTE or (not count and len(self.writes) >= TRACKED_CLIENTS):
                await reject(429, "Too many write requests", 60 - now % 60)
                return
            self.writes[client] = count + 1

        uploads = path.rstrip("/")
        image = method == "PUT" and (
            uploads == "/users/me/avatar" or
            (uploads.startswith("/portfolio/") and uploads.endswith("/image") and uploads.count("/") == 3)
        ) or (method == "POST" and uploads.startswith("/conversations/")
              and uploads.endswith("/images") and uploads.count("/") == 3)
        limit = MAX_AVATAR_BYTES if image else BODY_LIMIT
        lengths = [value for key, value in scope["headers"] if key == b"content-length"]
        if lengths and (len(lengths) != 1 or not lengths[0].isdigit() or len(lengths[0]) > 19):
            await reject(400, "Invalid content length")
            return
        if lengths and int(lengths[0]) > limit:
            await reject(413, "Request body exceeds limit")
            return

        self.active += 1
        try:
            if not write:
                await self.app(scope, receive, send)
                return
            body = bytearray()
            oversized = False
            try:
                async with timeout(15):
                    while True:
                        chunk = await receive()
                        if chunk["type"] == "http.disconnect":
                            return
                        data = chunk.get("body", b"")
                        if len(body) + len(data) > limit:
                            oversized = True
                            break
                        body.extend(data)
                        if not chunk.get("more_body"):
                            break
            except TimeoutError:
                await reject(408, "Request body timed out")
                return
            if oversized:
                await reject(413, "Request body exceeds limit")
                return

            sent = False

            async def replay():
                nonlocal sent
                if sent:
                    return await receive()
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            await self.app(scope, replay, send)
        finally:
            self.active -= 1
