import json
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, text
from sqlalchemy.orm import Session

from techinsight.articles.models import Category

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


def mistakes(response: Any) -> dict[str, str]:
    assert response.status_code == 422, response.text
    return {error["field"]: error["message"] for error in response.json()["errors"]}


def test_returns_the_stored_article_and_its_url(client: TestClient) -> None:
    started = datetime.now(UTC)

    response = client.post(ARTICLES, json=GIVEN | {"title": "  前後の空白  "})

    article = response.json()
    assert response.status_code == 201
    assert client.get(response.headers["location"]).json() == article
    assert article["title"] == "前後の空白"
    assert article["content"] == GIVEN["content"]
    assert article["published_at"] == "2025-01-31T00:00:00Z"  # 日本時間の 9 時
    assert datetime.fromisoformat(article["created_at"]) >= started


def test_every_mistake_is_explained(client: TestClient) -> None:
    given = {"title": "あ" * 201, "content": " \n", "author": "\0", "published_at": "昨日"}

    assert mistakes(client.post(ARTICLES, json=given)) == {
        "title": "200 文字以内で入力してください",
        "content": "入力してください",
        "author": "使えない文字（NUL）が含まれています",
        "category": "入力してください",
        "published_at": "2026-01-31T09:00 のような形の日時を入力してください",
    }


@pytest.mark.parametrize("value", ["\ud800", 1, None, 1.5, [], {}])
def test_values_that_are_not_text_are_refused(client: TestClient, value: Any) -> None:
    body = json.dumps(dict.fromkeys(GIVEN, value))

    response = client.post(ARTICLES, content=body, headers={"Content-Type": "application/json"})

    assert set(mistakes(response)) == set(GIVEN)


@pytest.mark.parametrize(
    ("value", "accepted"),
    [
        ("1970-01-01T00:00", True),
        ("1969-12-31T15:00Z", True),
        ("1969-12-31T14:59Z", False),
        ("2099-12-31T23:59", True),
        ("2099-12-31T14:59Z", True),
        ("2099-12-31T15:00Z", False),
        ("0001-01-01T00:00+14:00", False),
        ("9999-12-31T23:59-12:00", False),
    ],
)
def test_year_is_counted_in_japan_time(client: TestClient, value: str, accepted: bool) -> None:
    """年での絞り込みと同じ数え方にする。違うと、選べない年の記事ができてしまう。"""
    response = client.post(ARTICLES, json=GIVEN | {"published_at": value})

    if accepted:
        assert response.status_code == 201, response.text
    else:
        problem = "1970 年から 2099 年までの日時にしてください"
        assert mistakes(response) == {"published_at": problem}


def test_unknown_categories_are_refused(client: TestClient) -> None:
    response = client.post(ARTICLES, json=GIVEN | {"category": "Backends"})

    assert mistakes(response) == {"category": "登録されているカテゴリから選んでください"}


def test_answers_even_if_the_article_is_deleted_right_away(
    client: TestClient, engine: Engine
) -> None:
    def delete(_: Session) -> None:
        with engine.begin() as other:
            other.execute(text("DELETE FROM articles"))

    event.listen(client.app.state.sessions, "after_commit", delete)  # type: ignore[attr-defined]

    response = client.post(ARTICLES, json=GIVEN)

    assert response.status_code == 201
    assert response.json()["title"] == GIVEN["title"]
