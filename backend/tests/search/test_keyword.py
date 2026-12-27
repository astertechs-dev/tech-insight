from datetime import UTC, datetime
from typing import Any

import pytest
from conftest import AddArticle
from fastapi.testclient import TestClient


def search(client: TestClient, q: str, **params: str | int) -> dict[str, Any]:
    response = client.get("/api/v1/search/keyword", params={"q": q, **params})
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def titles(client: TestClient, q: str, **params: str | int) -> list[str]:
    return [item["article"]["title"] for item in search(client, q, **params)["items"]]


def test_finds_articles_that_contain_every_word(
    client: TestClient, add_article: AddArticle
) -> None:
    add_article(title="Redis の期限", content="キャッシュを消す")
    add_article(title="Redis の監視", content="メモリを見る")
    add_article(title="CDN の期限", content="キャッシュを消す")

    assert titles(client, "redis キャッシュ") == ["Redis の期限"]
    assert titles(client, "redis nginx") == []


@pytest.mark.parametrize(
    ("title", "q"),
    [
        pytest.param("Redis の設計", "REDIS", id="大文字と小文字"),
        pytest.param("ＲＥＤＩＳの設計", "redis", id="全角の英字"),
        pytest.param("ﾛｸﾞの設計", "ログ", id="半角カナ"),
        pytest.param("ログの設計", "ﾛｸﾞ", id="半角カナで探す"),
        pytest.param("キャッシュの設計", "ッシュの設", id="語の一部"),
        pytest.param("École の設計", "école", id="記号の付いた英字"),
        pytest.param("ΔΣ変調の設計", "ΔΣ変調", id="ギリシャ文字"),
        pytest.param("Redis の設計", "　redis　設計　", id="全角の空白で区切る"),
    ],
)
def test_ignores_how_the_word_is_written(
    client: TestClient, add_article: AddArticle, title: str, q: str
) -> None:
    add_article(title=title)

    [found] = search(client, q)["items"]

    # データベースと同じ決まりで探しているので、見つけた記事には必ず一致した部分がある
    assert any(part["matched"] for part in found["highlight"]["title"])


@pytest.mark.parametrize("q", ["%", "_", "\\", "/"])
def test_symbols_are_searched_as_they_are(
    client: TestClient, add_article: AddArticle, q: str
) -> None:
    add_article(title="記号のない題名", content="本文")
    add_article(title=f"記号 {q} の題名", content="本文")

    assert titles(client, q) == [f"記号 {q} の題名"]


def test_title_matches_come_first_then_newer_articles(
    client: TestClient, add_article: AddArticle
) -> None:
    add_article(title="新しい", content="Redis", published_at=datetime(2025, 4, 1, tzinfo=UTC))
    add_article(title="古い", content="Redis", published_at=datetime(2025, 1, 1, tzinfo=UTC))
    add_article(title="Redis 1", published_at=datetime(2025, 2, 1, tzinfo=UTC))
    add_article(title="Redis 2", published_at=datetime(2025, 3, 1, tzinfo=UTC))

    assert titles(client, "redis") == ["Redis 2", "Redis 1", "新しい", "古い"]
    assert titles(client, "redis", page=2, per_page=3) == ["古い"]


def test_articles_with_the_same_content_are_shown_once(
    client: TestClient, add_article: AddArticle
) -> None:
    add_article(author="Sato", published_at=datetime(2025, 1, 1, tzinfo=UTC))
    newest = add_article(author="Ito", published_at=datetime(2025, 3, 1, tzinfo=UTC))
    add_article(author="Sato", published_at=datetime(2025, 2, 1, tzinfo=UTC))
    add_article(content="題名だけが同じ記事", published_at=datetime(2024, 1, 1, tzinfo=UTC))

    found = search(client, "redis")

    assert [(item["article"]["id"], item["same_content"]) for item in found["items"]] == [
        (newest.id, 2),
        (newest.id + 2, 0),
    ]
    # 同じ内容の記事は、絞り込みに関係なく数える
    [by_sato] = search(client, "redis キャッシュ", author="Sato", year=2025)["items"]
    assert by_sato["same_content"] == 2
    assert found["total"] == 2
    assert found["facets"]["categories"] == [
        {"name": "Backend", "count": 2},
        {"name": "Frontend", "count": 0},
    ]


def test_articles_that_link_to_different_pages_are_not_the_same(
    client: TestClient, add_article: AddArticle
) -> None:
    add_article(content="[手順書](https://example.com/old)")
    add_article(content="[手順書](https://example.com/new)")

    assert [item["same_content"] for item in search(client, "手順書")["items"]] == [0, 0]


def test_options_match_the_results_after_switching(
    client: TestClient, add_article: AddArticle
) -> None:
    add_article(title="Redis 1", category="Backend", author="Ito")
    add_article(title="Redis 2", category="Frontend", author="Ito")
    add_article(title="Redis 3", category="Frontend", author="Sato")
    add_article(title="CDN", category="Frontend", author="Ito")

    found = search(client, "redis", category="Backend")

    assert [item["article"]["title"] for item in found["items"]] == ["Redis 1"]
    for option in found["facets"]["categories"]:
        switched = search(client, "redis", category=option["name"])
        assert switched["total"] == option["count"]


def test_rewritten_article_is_found_by_its_new_words(
    client: TestClient, add_article: AddArticle
) -> None:
    article = add_article(title="Redis の設計")
    rewritten = {
        "title": "Valkey の設計",
        "content": "本文",
        "author": "Sato",
        "category": "Backend",
        "published_at": "2025-01-31T09:00",
        "version": 1,
    }

    assert client.put(f"/api/v1/articles/{article.id}", json=rewritten).status_code == 200

    assert titles(client, "valkey") == ["Valkey の設計"]
    assert titles(client, "redis") == []


@pytest.mark.parametrize(
    ("params", "errors"),
    [
        ({}, [{"field": "q", "message": "入力してください"}]),
        ({"q": "　 "}, [{"field": "q", "message": "入力してください"}]),
        ({"q": "あ" * 201}, [{"field": "q", "message": "200 文字以内で入力してください"}]),
        ({"q": "a\0b"}, [{"field": "q", "message": "使えない文字（NUL）が含まれています"}]),
        (
            {"q": "redis", "tag": "x"},
            [{"field": "tag", "message": "この名前の項目はありません"}],
        ),
    ],
)
def test_explains_what_to_fix(
    client: TestClient, params: dict[str, str], errors: list[dict[str, str]]
) -> None:
    response = client.get("/api/v1/search/keyword", params=params)

    assert response.status_code == 422
    assert response.json()["errors"] == errors
