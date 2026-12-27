"""質問に内容の近い記事が見つかることを確かめる。近さは、記事の題名で指定する。"""

from datetime import UTC, datetime
from threading import Event
from typing import Any

import pytest
from conftest import AddArticle, TitleEmbedder
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from techinsight.embedding import backfill


@pytest.fixture
def embedder() -> TitleEmbedder:
    return TitleEmbedder()


def search(client: TestClient, q: str = "質問", **params: str | int) -> dict[str, Any]:
    response = client.get("/api/v1/search/semantic", params={"q": q, **params})
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def titles(found: dict[str, Any]) -> list[str]:
    return [item["article"]["title"] for item in found["items"]]


def near(found: dict[str, Any]) -> tuple[int, float | None]:
    """近いとした記事の件数と、その境目。"""
    return found["near"]["count"], found["near"]["threshold"]


def test_nearer_articles_come_first(client: TestClient, add_searchable: AddArticle) -> None:
    add_searchable("0.702")
    add_searchable("0.902")
    add_searchable("0.802")

    found = search(client)

    assert titles(found) == ["0.902", "0.802", "0.702"]
    assert [item["similarity"] for item in found["items"]] == pytest.approx(
        [0.902, 0.802, 0.702], abs=1e-3
    )
    assert titles(search(client, page=2, per_page=2)) == ["0.702"]


def test_articles_close_to_the_best_one_are_near(
    client: TestClient, add_searchable: AddArticle
) -> None:
    for title in ("0.802", "0.797", "0.752", "0.747", "0.302"):
        add_searchable(title)

    found = search(client)

    assert near(found) == (3, 0.75)
    assert found["total"] == 5


def test_fewer_articles_are_near_when_all_are_about_equally_close(
    client: TestClient, add_searchable: AddArticle
) -> None:
    """いちばん近い記事と、いちばん遠い記事の差の 5 分の 1 までにする。"""
    for title in ("0.802", "0.782", "0.777", "0.702"):
        add_searchable(title)

    assert near(search(client)) == (2, 0.78)


def test_short_article_does_not_decide_what_is_near(
    client: TestClient, add_searchable: AddArticle
) -> None:
    """短い記事が飛び抜けて近くても、次に近い記事を基準にする。"""
    add_searchable("0.902", content="あ" * 66 + "a")  # 199 バイト
    add_searchable("0.802", content="あ" * 66 + "aa")
    add_searchable("0.772")
    add_searchable("0.302")

    assert near(search(client)) == (3, 0.75)


def test_short_article_is_near_when_it_is_the_only_one(
    client: TestClient, add_searchable: AddArticle
) -> None:
    add_searchable("0.802", content="短い本文")
    add_searchable("0.377", content="長い本文" * 20)

    assert near(search(client)) == (1, 0.75)


def test_nothing_is_near_when_the_best_article_is_far(
    client: TestClient, add_searchable: AddArticle
) -> None:
    """近い記事がなくても、近い順の一覧は返す。"""
    add_searchable("0.377")
    add_searchable("0.302")

    found = search(client)

    assert near(found) == (0, None)
    assert titles(found) == ["0.377", "0.302"]
    assert {facet["count"] for facet in found["facets"]["categories"]} == {0}

    add_searchable("0.382")
    assert near(search(client)) == (2, 0.365)


def test_near_articles_are_strong_when_the_best_one_is_close_enough(
    client: TestClient, add_searchable: AddArticle
) -> None:
    """短い記事でも、いちばん近い記事が届けばよい。絞り込んでも変わらない。"""
    add_searchable("0.377", category="Frontend")
    assert search(client)["near"]["strong"] is False

    add_searchable("0.447", category="Frontend")
    assert search(client)["near"] == {"count": 1, "threshold": 0.435, "strong": False}

    add_searchable("0.452", content="短い本文", category="Backend")
    assert search(client)["near"]["strong"] is True
    assert search(client, category="Frontend")["near"]["strong"] is True


@pytest.mark.parametrize("q", ["？？？", "...", "→", "🚀", "👨‍👩‍👧"])
def test_nothing_is_near_a_question_without_words(
    client: TestClient, add_searchable: AddArticle, q: str
) -> None:
    """記号や絵文字だけでは、知りたいことが分からない。それでも、近い順の一覧は返す。"""
    add_searchable("0.802", category="Backend")

    found = search(client, q)

    assert found["near"] == {"count": 0, "threshold": None, "strong": False}
    assert titles(found) == ["0.802"]
    assert {facet["count"] for facet in found["facets"]["categories"]} == {0}


@pytest.mark.parametrize("q", ["C", "404", "🚀 公開", "ﾃｽﾄ"])
def test_one_word_is_enough_to_look_for_near_articles(
    client: TestClient, add_searchable: AddArticle, q: str
) -> None:
    add_searchable("0.802")

    found = search(client, q)

    assert (found["near"]["count"], found["near"]["strong"]) == (1, True)


def test_filters_do_not_change_what_is_near(client: TestClient, add_searchable: AddArticle) -> None:
    add_searchable("0.802", category="Backend")
    add_searchable("0.772", category="Frontend", author="Sato")
    add_searchable("0.302", category="Frontend", author="Suzuki")

    assert near(search(client, category="Frontend")) == (1, 0.75)
    assert near(search(client, author="Suzuki")) == (0, 0.75)


def test_facets_count_only_near_articles(client: TestClient, add_searchable: AddArticle) -> None:
    add_searchable("0.802", category="Backend", author="Sato")
    add_searchable("0.792", category="Frontend", author="Sato")
    add_searchable("0.782", category="Frontend", author="Suzuki")
    add_searchable("0.702", category="Backend", author="Suzuki")

    facets = search(client, category="Frontend")["facets"]

    assert facets["categories"] == [
        {"name": "Backend", "count": 1},
        {"name": "Frontend", "count": 2},
    ]
    assert facets["authors"] == [{"name": "Sato", "count": 1}, {"name": "Suzuki", "count": 1}]


def test_distribution_covers_every_article_even_when_filtered(
    client: TestClient, add_searchable: AddArticle
) -> None:
    add_searchable("0.802", category="Backend")
    add_searchable("0.801", category="Backend", content="長い本文" * 20)
    add_searchable("0.797", category="Frontend")
    add_searchable("0.782", category="Backend")

    assert search(client)["distribution"] == {
        "start": 0.78,
        "step": 0.005,
        "categories": [
            {"name": "Backend", "counts": [1, 0, 0, 0, 2]},
            {"name": "Frontend", "counts": [0, 0, 0, 1, 0]},
        ],
    }
    assert search(client, category="Frontend")["distribution"] == {
        "start": 0.78,
        "step": 0.005,
        "categories": [{"name": "Frontend", "counts": [0, 0, 0, 1, 0]}],
    }


def test_articles_with_the_same_content_are_shown_once(
    client: TestClient, add_searchable: AddArticle
) -> None:
    add_searchable("0.802", author="Sato", published_at=datetime(2025, 1, 1, tzinfo=UTC))
    add_searchable("0.802", author="Suzuki", published_at=datetime(2025, 2, 1, tzinfo=UTC))
    add_searchable("0.302")

    found = search(client)

    assert [(item["article"]["author"], item["same_content"]) for item in found["items"]] == [
        ("Suzuki", 1),
        ("Sato", 0),
    ]
    assert (found["total"], found["near"]["count"]) == (2, 1)
    # 著者で絞り込むと、その著者の記事のうち、いちばん新しいものを見せる
    assert search(client, author="Sato")["items"][0]["article"]["author"] == "Sato"


def test_new_and_edited_articles_are_found_at_once(
    client: TestClient, add_searchable: AddArticle
) -> None:
    given = {
        "title": "0.802",
        "content": "本文",
        "author": "Sato",
        "category": "Backend",
        "published_at": "2025-01-31T09:00:00+09:00",
    }
    add_searchable("0.702")

    article = client.post("/api/v1/articles", json=given).json()
    assert titles(search(client)) == ["0.802", "0.702"]

    client.put(f"/api/v1/articles/{article['id']}", json=given | {"title": "0.602", "version": 1})
    assert titles(search(client)) == ["0.702", "0.602"]


def test_deleted_articles_do_not_affect_what_is_near(
    client: TestClient, session: Session, add_searchable: AddArticle
) -> None:
    """記事を消した後も、そのベクトルは次の見直しまで残っている。"""
    deleted = add_searchable("0.902")
    add_searchable("0.802")
    add_searchable("0.302")
    session.delete(deleted)
    session.commit()

    assert near(search(client)) == (1, 0.75)


def test_reports_articles_not_yet_computed(
    client: TestClient, engine: Engine, add_searchable: AddArticle, add_article: AddArticle
) -> None:
    add_searchable("0.802")
    add_article(title="0.902")
    add_article(title="0.902", author="Suzuki")

    found = search(client)

    assert titles(found) == ["0.802"]
    assert found["pending"] == 1


def test_vectors_of_another_model_are_not_compared(
    client: TestClient, engine: Engine, add_article: AddArticle
) -> None:
    add_article(title="0.802")
    backfill.fill(sessionmaker(engine), TitleEmbedder("old"), Event())

    found = search(client)

    assert (found["items"], found["pending"]) == ([], 1)
    assert found["distribution"] == {"start": 0, "step": 0.005, "categories": []}


def test_full_width_letters_mean_the_same(client: TestClient, embedder: TitleEmbedder) -> None:
    search(client, "ＲＥＤＩＳの ｷｬｯｼｭ")

    assert embedder.asked == ["REDISの キャッシュ"]
