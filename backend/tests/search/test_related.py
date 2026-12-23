"""ある記事と内容の近い記事が見つかることを確かめる。元の記事の題名は「1」にし、近さは題名で指定する。"""

from collections.abc import Callable
from datetime import UTC, datetime
from types import ModuleType
from typing import Any

import pytest
from conftest import AddArticle, TitleEmbedder
from fastapi.testclient import TestClient

from techinsight.search import related


@pytest.fixture
def embedder() -> TitleEmbedder:
    return TitleEmbedder()


def find_related(client: TestClient, article_id: int) -> dict[str, Any]:
    response = client.get(f"/api/v1/articles/{article_id}/related")
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def titles(found: dict[str, Any]) -> list[str]:
    return [item["article"]["title"] for item in found["similar"]]


def test_similar_articles_are_listed_from_the_nearest(
    client: TestClient, add_searchable: AddArticle
) -> None:
    article = add_searchable("1")
    add_searchable("0.802")
    add_searchable("0.902")
    add_searchable("0.672")
    add_searchable("0.668")  # 近いとは言えない

    found = find_related(client, article.id)

    assert titles(found) == ["0.902", "0.802", "0.672"]
    assert [item["similarity"] for item in found["similar"]] == pytest.approx(
        [0.902, 0.802, 0.672], abs=1e-3
    )
    assert found["same_content"] == []


def test_same_content_is_listed_separately(client: TestClient, add_searchable: AddArticle) -> None:
    article = add_searchable("1", author="Sato")
    add_searchable("1", author="Suzuki", published_at=datetime(2025, 1, 1, tzinfo=UTC))
    add_searchable("1", author="Tanaka", published_at=datetime(2025, 2, 1, tzinfo=UTC))
    add_searchable("0.902")

    found = find_related(client, article.id)

    assert [item["author"] for item in found["same_content"]] == ["Tanaka", "Suzuki"]
    assert found["same_content_total"] == 2
    assert titles(found) == ["0.902"]


def test_similar_articles_with_the_same_content_are_merged(
    client: TestClient, add_searchable: AddArticle
) -> None:
    article = add_searchable("1")
    add_searchable("0.902", author="Sato", published_at=datetime(2025, 1, 1, tzinfo=UTC))
    add_searchable("0.902", author="Suzuki", published_at=datetime(2025, 2, 1, tzinfo=UTC))

    [item] = find_related(client, article.id)["similar"]

    assert (item["article"]["author"], item["same_content"]) == ("Suzuki", 1)


def test_at_most_five_similar_articles_are_listed(
    client: TestClient, add_searchable: AddArticle
) -> None:
    article = add_searchable("1")
    for title in ("0.91", "0.92", "0.93", "0.94", "0.95", "0.96"):
        add_searchable(title)

    assert titles(find_related(client, article.id)) == ["0.96", "0.95", "0.94", "0.93", "0.92"]


def test_at_most_twenty_articles_with_the_same_content_are_listed(
    client: TestClient, add_article: AddArticle
) -> None:
    article = add_article()
    for _ in range(21):
        add_article()

    found = find_related(client, article.id)

    assert (len(found["same_content"]), found["same_content_total"]) == (20, 21)


def test_tells_that_some_vectors_are_not_computed_yet(
    client: TestClient, add_article: AddArticle, add_searchable: AddArticle
) -> None:
    computed = add_searchable("0.902")
    waiting = add_article(title="1")
    add_article(title="1", author="Suzuki")

    found = find_related(client, waiting.id)
    assert (found["similar"], found["pending"]) == ([], 1)
    assert [item["author"] for item in found["same_content"]] == ["Suzuki"]

    found = find_related(client, computed.id)
    assert (found["similar"], found["pending"]) == ([], 1)


def test_vectors_computed_while_searching_are_not_overlooked(
    client: TestClient,
    add_article: AddArticle,
    finish_after_counting: Callable[[ModuleType], None],
) -> None:
    article = add_article(title="1")
    add_article(title="0.902")
    finish_after_counting(related)

    found = find_related(client, article.id)

    assert (titles(found), found["pending"]) == (["0.902"], 2)


def test_article_that_does_not_exist(client: TestClient) -> None:
    response = client.get("/api/v1/articles/1/related")

    assert response.status_code == 404
    assert response.json()["type"] == "/problems/article-not-found"
