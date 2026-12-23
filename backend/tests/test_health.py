from collections.abc import Iterator
from time import monotonic

import pytest
from fastapi.testclient import TestClient
from pydantic import PostgresDsn
from sqlalchemy import create_engine, text

from techinsight.config import Settings
from techinsight.main import create_app


@pytest.fixture
def client_without_database() -> Iterator[TestClient]:
    """何も動いていないポートにつなごうとする API。"""
    settings = Settings(database_url=PostgresDsn("postgresql+psycopg://nobody@127.0.0.1:1/none"))
    with TestClient(create_app(settings)) as client:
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
    assert monotonic() - started < 5


def test_live_without_database(client_without_database: TestClient) -> None:
    assert client_without_database.get("/healthz").status_code == 200


def test_migrations_enable_search_extensions(settings: Settings) -> None:
    engine = create_engine(str(settings.database_url))
    with engine.connect() as connection:
        extensions = set(connection.scalars(text("SELECT extname FROM pg_extension")))
    engine.dispose()

    assert {"vector", "pg_trgm"} <= extensions
