from collections.abc import Iterator
from time import monotonic

import pytest
from conftest import FakeEmbedder
from fastapi.testclient import TestClient
from pydantic import PostgresDsn
from testcontainers.community.postgres import PostgresContainer

from techinsight.config import Settings
from techinsight.main import create_app

# 画面が API を待つ時間。これより早く答えないと、画面は理由を伝えられない
PAGE_TIMEOUT = 10


@pytest.fixture
def client_without_database() -> Iterator[TestClient]:
    """何も動いていないポートにつなごうとする API。"""
    settings = Settings(database_url=PostgresDsn("postgresql+psycopg://nobody@127.0.0.1:1/none"))
    with TestClient(create_app(settings, FakeEmbedder())) as client:
        yield client


def test_ready_when_database_responds(client: TestClient) -> None:
    response = client.get("/readyz")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_not_ready_without_database(client_without_database: TestClient) -> None:
    started = monotonic()
    response = client_without_database.get("/readyz")

    assert response.status_code == 503
    assert response.headers["content-type"] == "application/problem+json"
    assert response.headers["retry-after"] == "5"
    assert response.json()["title"] == "データベースが応答しません"
    assert monotonic() - started < PAGE_TIMEOUT


def test_not_ready_while_database_is_frozen(
    client: TestClient, postgres: PostgresContainer
) -> None:
    """接続は受け付けるのに返事をしない状態でも、待ち続けない。"""
    assert client.get("/readyz").status_code == 200

    postgres.get_wrapped_container().pause()
    try:
        started = monotonic()
        response = client.get("/readyz")
        elapsed = monotonic() - started
    finally:
        postgres.get_wrapped_container().unpause()

    assert response.status_code == 503
    assert elapsed < PAGE_TIMEOUT


def test_live_without_database(client_without_database: TestClient) -> None:
    assert client_without_database.get("/healthz").status_code == 200
