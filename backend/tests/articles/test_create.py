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
