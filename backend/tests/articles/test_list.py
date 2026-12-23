from datetime import UTC, datetime
from typing import Any

from conftest import AddArticle
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

ARTICLES = "/api/v1/articles"


def listed(client: TestClient, **params: str | int) -> dict[str, Any]:
    response = client.get(ARTICLES, params=params)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def titles(client: TestClient, **params: str | int) -> list[str]:
    return [item["title"] for item in listed(client, **params)["items"]]


def test_sorts_by_publication_date(client: TestClient, add_article: AddArticle) -> None:
    add_article(title="中", published_at=datetime(2025, 2, 1, tzinfo=UTC))
    add_article(title="新", published_at=datetime(2025, 3, 1, tzinfo=UTC))
    add_article(title="古", published_at=datetime(2025, 1, 1, tzinfo=UTC))

    assert titles(client) == ["新", "中", "古"]
    assert titles(client, sort="oldest") == ["古", "中", "新"]


def test_pages_never_repeat_or_skip_articles(client: TestClient, add_article: AddArticle) -> None:
    """公開日時がすべて同じでも、順番がページごとに変わらない。"""
    for number in range(5):
        add_article(title=f"記事 {number}")

    pages = [titles(client, page=page, per_page=2) for page in (1, 2, 3, 4)]

    assert pages == [["記事 4", "記事 3"], ["記事 2", "記事 1"], ["記事 0"], []]


def test_filters_can_be_combined(client: TestClient, add_article: AddArticle) -> None:
    add_article(title="A", category="Backend", author="Sato")
    add_article(title="B", category="Backend", author="Ito")
    add_article(title="C", category="Frontend", author="Sato")

    assert titles(client, category="Backend") == ["B", "A"]
    assert titles(client, author="Sato") == ["C", "A"]
    assert titles(client, category="Backend", author="Sato") == ["A"]
    assert titles(client, category="ない") == []


def test_years_are_counted_in_japanese_time(client: TestClient, add_article: AddArticle) -> None:
    add_article(title="大みそか", published_at=datetime(2024, 12, 31, 14, 59, tzinfo=UTC))
    add_article(title="元日", published_at=datetime(2024, 12, 31, 15, 0, tzinfo=UTC))

    assert titles(client, year=2024) == ["大みそか"]
    assert titles(client, year=2025) == ["元日"]


def test_shows_the_beginning_of_the_text_and_the_total(
    client: TestClient, add_article: AddArticle
) -> None:
    article = add_article()
    add_article(content="長い文章。" * 100)

    assert listed(client, per_page=1, page=2) == {
        "items": [
            {
                "id": article.id,
                "title": "Redis のキャッシュ設計",
                "excerpt": "期限 必ず付ける。",
                "author": "Sato",
                "category": "Backend",
                "published_at": "2025-01-31T00:00:00Z",
            }
        ],
        "total": 2,
        "page": 2,
        "per_page": 1,
    }
    assert len(listed(client)["items"][0]["excerpt"]) == 200


def test_times_are_utc_whatever_the_database_prefers(
    client: TestClient, session: Session, add_article: AddArticle
) -> None:
    add_article()
    session.execute(text("ALTER ROLE CURRENT_USER SET timezone = 'Asia/Tokyo'"))
    session.commit()
    try:
        [item] = listed(client)["items"]
    finally:
        session.execute(text("ALTER ROLE CURRENT_USER RESET timezone"))
        session.commit()

    assert item["published_at"] == "2025-01-31T00:00:00Z"


def test_wrong_parameters_are_explained(client: TestClient) -> None:
    params = {
        "category": "",
        "author": "\0",
        "year": "1969",
        "page": "0",
        "per_page": "101",
        "sort": "popular",
        "categry": "Backend",
    }

    response = client.get(ARTICLES, params=params)

    assert response.status_code == 422
    assert {error["field"]: error["message"] for error in response.json()["errors"]} == {
        "category": "入力してください",
        "author": "使えない文字（NUL）が含まれています",
        "year": "1970 以上の数にしてください",
        "page": "1 以上の数にしてください",
        "per_page": "100 以下の数にしてください",
        "sort": "newest、oldest のどれかにしてください",
        "categry": "この名前の項目はありません",
    }
