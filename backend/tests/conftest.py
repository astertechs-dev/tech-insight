"""テストで共有する準備。データベースは、本番と同じイメージのコンテナを使う。"""

from collections.abc import Callable, Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session
from testcontainers.community.postgres import PostgresContainer

from techinsight.articles.models import Article, Category
from techinsight.config import Settings
from techinsight.database import Base
from techinsight.main import create_app

BACKEND = Path(__file__).parents[1]

type AddArticle = Callable[..., Article]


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


@pytest.fixture
def add_article(session: Session) -> AddArticle:
    """記事を 1 件加える。指定しなかった項目には、決まった値が入る。"""
    categories = {name: Category(name=name) for name in ("Backend", "Frontend")}
    session.add_all(categories.values())
    session.commit()

    def add(category: str = "Backend", **given: Any) -> Article:
        values = {
            "title": "Redis のキャッシュ設計",
            "content": "# 期限\n\n**必ず**付ける。",
            "author": "Sato",
            "published_at": datetime(2025, 1, 31, tzinfo=UTC),
        }
        article = Article(**values | given, category=categories[category])
        session.add(article)
        session.commit()
        return article

    return add
