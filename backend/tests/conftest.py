"""テストで共有する準備。データベースは、本番と同じイメージのコンテナを使う。"""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from testcontainers.community.postgres import PostgresContainer

from techinsight.config import Settings
from techinsight.main import create_app

BACKEND = Path(__file__).parents[1]


@pytest.fixture(scope="session")
def postgres() -> Iterator[PostgresContainer]:
    with PostgresContainer("pgvector/pgvector:0.8.7-pg18", driver="psycopg") as container:
        yield container


@pytest.fixture(scope="session")
def settings(postgres: PostgresContainer) -> Iterator[Settings]:
    """空のデータベースに、マイグレーションを適用する。"""
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("DATABASE_URL", postgres.get_connection_url())
        command.upgrade(Config(toml_file=BACKEND / "pyproject.toml"), "head")
        yield Settings()


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(settings)) as client:
        yield client
