"""投稿や更新をしたときに、その場でベクトルができることを確かめる。"""

from typing import Any

import pytest
from conftest import FakeEmbedder
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from techinsight.articles.models import Article, Category
from techinsight.embedding.models import ArticleVector

ARTICLES = "/api/v1/articles"

GIVEN = {
    "title": "Redis のキャッシュ設計",
    "content": "# 期限\n\n**必ず**付ける。",
    "author": "Sato",
    "category": "Backend",
    "published_at": "2025-01-31T09:00",
}


@pytest.fixture(autouse=True)
def category(session: Session) -> None:
    session.add(Category(name="Backend"))
    session.commit()


def post(client: TestClient, **given: Any) -> dict[str, Any]:
    response = client.post(ARTICLES, json=GIVEN | given)
    assert response.status_code == 201, response.text
    article: dict[str, Any] = response.json()
    return article


def put(client: TestClient, article: dict[str, Any], **given: Any) -> None:
    body = GIVEN | {"version": article["version"]} | given
    response = client.put(f"{ARTICLES}/{article['id']}", json=body)
    assert response.status_code == 200, response.text


def vector_of(session: Session, article: dict[str, Any]) -> ArticleVector:
    key = select(Article.content_key).where(Article.id == article["id"])
    return session.scalars(
        select(ArticleVector).where(ArticleVector.content_key == key.scalar_subquery())
    ).one()


def test_new_article_gets_a_vector_of_its_title_and_text(
    client: TestClient, session: Session, embedder: FakeEmbedder
) -> None:
    article = post(client)

    vector = vector_of(session, article)
    assert vector.model == embedder.name
    # Markdown の記号は、意味に関係しないので渡さない
    expected = embedder.embed_document(GIVEN["title"], "期限\n必ず付ける。")
    assert vector.embedding == pytest.approx(expected, abs=1e-3)


def test_changed_text_gets_a_new_vector(
    client: TestClient, session: Session, embedder: FakeEmbedder
) -> None:
    article = post(client)
    put(client, article, content="書き直した本文")

    expected = embedder.embed_document(GIVEN["title"], "書き直した本文")
    assert vector_of(session, article).embedding == pytest.approx(expected, abs=1e-3)


def test_same_text_is_computed_only_once(client: TestClient, embedder: FakeEmbedder) -> None:
    article = post(client)
    post(client, author="Suzuki")
    put(client, article, author="Tanaka")

    assert embedder.computed == [GIVEN["title"]]
