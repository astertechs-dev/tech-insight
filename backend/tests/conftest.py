"""テストで共有する準備。データベースは、本番と同じイメージのコンテナを使う。"""

from collections.abc import Callable, Iterator, Sequence
from datetime import UTC, datetime
from pathlib import Path
from threading import Event
from types import ModuleType
from typing import Any
from uuid import UUID
from zlib import crc32

import numpy as np
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, Select, create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from testcontainers.community.postgres import PostgresContainer

from techinsight.articles.models import Article, Category
from techinsight.config import Settings
from techinsight.database import Base
from techinsight.embedding import backfill
from techinsight.embedding.embedder import Vector
from techinsight.embedding.models import DIMENSIONS
from techinsight.embedding.store import find_missing
from techinsight.main import create_app

BACKEND = Path(__file__).parents[1]

type AddArticle = Callable[..., Article]


class FakeEmbedder:
    """本物のモデルの代わり。同じ語を多く含む文章ほど、近いベクトルになる。"""

    def __init__(self, name: str = "fake") -> None:
        self.name = name
        self.computed: list[str] = []  # ベクトルを計算した記事の題名

    def embed_query(self, query: str) -> Vector:
        vector = np.zeros(DIMENSIONS, dtype=np.float32)
        for word in query.lower().split():
            vector[crc32(word.encode()) % DIMENSIONS] += 1
        length: Vector = np.linalg.norm(vector, keepdims=True)
        return vector / length

    def embed_document(self, title: str, text: str) -> Vector:
        self.computed.append(title)
        return self.embed_query(f"{title} {text}")


class TitleEmbedder(FakeEmbedder):
    """どの質問とも、題名の先頭に書いた値だけ近いベクトルにする。題名が「1」の記事とも同じである。"""

    def __init__(self, name: str = "title") -> None:
        super().__init__(name)
        self.asked: list[str] = []

    def embed_query(self, query: str) -> Vector:
        self.asked.append(query)
        return self._vector(1)

    def embed_document(self, title: str, text: str) -> Vector:
        self.computed.append(title)
        return self._vector(float(title.split()[0]))

    def _vector(self, similarity: float) -> Vector:
        vector = np.zeros(DIMENSIONS, dtype=np.float32)
        vector[:2] = similarity, np.sqrt(1 - similarity**2)
        return vector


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


def truncate_tables(engine: Engine) -> None:
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY"))


@pytest.fixture
def empty_tables(engine: Engine) -> None:
    truncate_tables(engine)


@pytest.fixture
def session(engine: Engine, empty_tables: None) -> Iterator[Session]:
    """記事が 1 件もないデータベースにつながるセッション。"""
    with Session(engine) as session:
        yield session


@pytest.fixture
def embedder() -> FakeEmbedder:
    return FakeEmbedder()


@pytest.fixture
def client(settings: Settings, embedder: FakeEmbedder, empty_tables: None) -> Iterator[TestClient]:
    """記事が 1 件もないデータベースを使う API。結果が毎回同じになるように、裏側の計算は止める。"""
    with TestClient(create_app(settings, embedder, backfill=False)) as client:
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


@pytest.fixture
def add_searchable(engine: Engine, embedder: FakeEmbedder, add_article: AddArticle) -> AddArticle:
    """記事を加え、意味で探せるようにベクトルも用意する。"""

    def add(title: str, **given: Any) -> Article:
        article = add_article(title=title, **given)
        backfill.fill(sessionmaker(engine), embedder, Event())
        return article

    return add


@pytest.fixture
def finish_after_counting(
    engine: Engine, embedder: FakeEmbedder, monkeypatch: pytest.MonkeyPatch
) -> Callable[[ModuleType], None]:
    """計算の済んでいない記事を、指定した部品が数えた直後に、残りの計算が済むようにする。"""

    def patch(module: ModuleType) -> None:
        def count(session: Session, model: str) -> Sequence[UUID]:
            missing = find_missing(session, model)
            backfill.fill(sessionmaker(engine), embedder, Event())
            return missing

        monkeypatch.setattr(module, "find_missing", count)

    return patch


@pytest.fixture(scope="module")
def ten_thousand_articles(engine: Engine) -> Iterator[Session]:
    """1 万件の記事につながるセッション。作るのに時間がかかるので、読むだけのテストで使い回す。

    100 件に 1 件だけ、題名に「コンテナの監視」が入る。
    """
    truncate_tables(engine)
    with Session(engine) as session:
        session.execute(
            text("INSERT INTO categories (name) SELECT 'カテゴリ ' || generate_series(1, 4)")
        )
        session.execute(
            text("""
                INSERT INTO articles (title, content, body_text, author, category_id, published_at)
                SELECT '記事 ' || n || CASE WHEN n % 100 = 0 THEN ' コンテナの監視' ELSE '' END,
                       repeat('body ', 60), repeat('body ', 60), '著者 ' || n % 8,
                       1 + n % 4, timestamptz '2023-01-01' + n * interval '1 hour'
                FROM generate_series(1, 10000) n
            """)
        )
        session.commit()
        # 本番では自動で行われる片付け。済むまでは、索引だけで足りる場面でも表を読みにいく
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
            connection.execute(text("VACUUM ANALYZE articles"))
        yield session


def plan_nodes(session: Session, statement: Select[Any]) -> list[str]:
    """PostgreSQL が問い合わせに選んだ手順を、外側から順に並べる。"""
    sql = statement.compile(session.get_bind(), compile_kwargs={"literal_binds": True})
    root = session.scalar(text(f"EXPLAIN (FORMAT JSON) {sql}"))[0]["Plan"]
    nodes, waiting = [], [root]
    while waiting:
        node = waiting.pop(0)
        target = node.get("Relation Name") or node.get("Index Name")
        nodes.append(f"{node['Node Type']} on {target}" if target else node["Node Type"])
        waiting += node.get("Plans", [])
    return nodes
