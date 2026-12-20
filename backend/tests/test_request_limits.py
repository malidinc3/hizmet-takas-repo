import asyncio
import json
import os

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.request_limits import BODY_LIMIT, RequestLimits
from app.services.database import database_connection
from app.services.profile_details import MAX_AVATAR_BYTES


def test_oversized_request_does_not_reach_api_and_preserves_cors():
    origin = "http://localhost:5173"
    with TestClient(create_app(frontend_origins=(origin,))) as client:
        response = client.post("/users", content=b"x" * (BODY_LIMIT + 1), headers={"Origin": origin})
        assert response.status_code == 413
        assert response.headers["access-control-allow-origin"] == origin
        assert client.put("/users/me/avatar", headers={"Content-Length": str(MAX_AVATAR_BYTES + 1)}).status_code == 413
        assert client.get("/search", params={"q": "x" * 8192}).status_code == 414
        assert client.get("/health").status_code == 200


def test_chunked_body_without_content_length_stops_before_routing():
    async def check():
        async def unexpected_app(scope, receive, send):
            pytest.fail("Oversized body reached the application")

        chunks = iter((
            {"type": "http.request", "body": b"x" * BODY_LIMIT, "more_body": True},
            {"type": "http.request", "body": b"x", "more_body": False},
        ))
        sent = []

        async def receive():
            return next(chunks)

        async def send(message):
            sent.append(message)

        await RequestLimits(unexpected_app)(
            {"type": "http", "path": "/users", "query_string": b"", "headers": [], "method": "POST"},
            receive,
            send,
        )
        assert sent[0]["status"] == 413

    asyncio.run(check())


def test_invalid_text_is_rejected_before_create_and_not_echoed(monkeypatch):
    application = create_app()
    service = application.state.profile_service
    create = service.create
    created = []

    def record(data):
        created.append(data)
        return create(data)

    monkeypatch.setattr(service, "create", record)
    with TestClient(application) as client:
        for text in ("private\x00input", "private\ud800input", "x" * 101):
            response = client.post("/users", content=json.dumps({"name": text, "email": "test@example.test"}),
                                   headers={"Content-Type": "application/json"})
            assert response.status_code == 422
            assert "input" not in response.json()["detail"][0]
            assert text not in response.text
        assert not created
        response = client.post("/users", json={
            "name": "Ali O'Neil", "email": "test@example.test", "bio": "Türkçe not 🌿\nİkinci satır",
        })
        assert response.status_code == 201
        assert len(created) == 1


def test_default_search_limit_and_invalid_search_bounds(monkeypatch):
    application = create_app()
    called = []

    def search(keyword, kind, filters):
        called.append(filters)
        return []

    monkeypatch.setattr(application.state.listing_service, "search", search)
    with TestClient(application) as client:
        assert client.get("/search").status_code == 200
        assert called[0].limit == 100
        assert client.get("/search", params={"offset": 10001}).status_code == 422
        assert client.get("/search", params={"q": "a\x00b"}).status_code == 422
        assert client.get(f"/users/{2**63}").status_code == 404
        assert len(called) == 1


def test_write_limits_use_connection_address_and_allow_retry(monkeypatch):
    import app.request_limits as limits

    monkeypatch.setattr(limits, "WRITES_PER_MINUTE", 2)
    now = 10
    monkeypatch.setattr(limits, "monotonic", lambda: now)
    with TestClient(create_app()) as client:
        for attempt in range(2):
            assert client.post("/users", json={"name": "Ali", "email": f"{attempt}@example.test"}).status_code == 201
        blocked = client.post("/users", json={}, headers={"X-Forwarded-For": "192.0.2.1"})
        assert blocked.status_code == 429
        assert blocked.headers["retry-after"] == "50"
        assert client.get("/health").status_code == 200
        now = 60
        assert client.post("/users", json={"name": "Ali", "email": "third@example.test"}).status_code == 201


def test_concurrent_request_limit_releases_slot(monkeypatch):
    import app.request_limits as limits

    monkeypatch.setattr(limits, "MAX_ACTIVE_REQUESTS", 1)

    async def check():
        entered, release = asyncio.Event(), asyncio.Event()

        async def app(scope, receive, send):
            entered.set()
            await release.wait()
            await send({"type": "http.response.start", "status": 200})

        async def receive():
            pytest.fail("GET did not need to receive an upload")

        sent = []

        async def send(message):
            if message["type"] == "http.response.start":
                sent.append(message["status"])

        guard = RequestLimits(app)
        scope = {"type": "http", "path": "/search", "query_string": b"", "headers": [], "method": "GET"}
        first = asyncio.create_task(guard(scope, receive, send))
        await entered.wait()
        await guard(scope, receive, send)
        release.set()
        await first
        await guard(scope, receive, send)
        assert sent == [503, 200, 200]

    asyncio.run(check())


def test_postgres_applies_timeouts_to_api_transaction():
    url = os.getenv("POSTGRES_COMMUNITY_TEST_URL")
    if not url:
        pytest.skip("Requires disposable PostgreSQL")
    with database_connection(url, connect_timeout=5) as connection:
        assert connection.execute("SHOW statement_timeout").fetchone() == ("5s",)
        assert connection.execute("SHOW lock_timeout").fetchone() == ("2s",)
