"""テストで共有する準備。データベースは、本番と同じイメージのコンテナを使う。"""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session
from testcontainers.community.postgres import PostgresContainer

from techinsight.config import Settings
from techinsight.database import Base
from techinsight.main import create_app

BACKEND = Path(__file__).parents[1]


def alembic_config() -> Config:
    return Config(toml_file=BACKEND / "pyproject.toml")


@pytest.fixture(scope="session")
def postgres() -> Iterator[PostgresContainer]:
    with PostgresContainer("pgvector/pgvector:0.8.7-pg18", driver="psycopg") as container:
        yield container


@pytest.fixture(scope="session")
def settings(postgres: PostgresContainer) -> Iterator[Settings]:
    """空のデータベースに、マイグレーションを適用する。"""
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("DATABASE_URL", postgres.get_connection_url())
        command.upgrade(alembic_config(), "head")
        yield Settings()


@pytest.fixture(scope="session")
def engine(settings: Settings) -> Iterator[Engine]:
    engine = create_engine(str(settings.database_url))
    yield engine
    engine.dispose()


@pytest.fixture
def empty_tables(engine: Engine) -> None:
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY"))


@pytest.fixture
def session(engine: Engine, empty_tables: None) -> Iterator[Session]:
    """記事が 1 件もないデータベースにつながるセッション。"""
    with Session(engine) as session:
        yield session


@pytest.fixture
def client(settings: Settings, empty_tables: None) -> Iterator[TestClient]:
    """記事が 1 件もないデータベースを使う API。"""
    with TestClient(create_app(settings)) as client:
        yield client
