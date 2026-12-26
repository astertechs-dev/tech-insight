import json
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, text
from sqlalchemy.exc import IntegrityError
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
KEY = {"Idempotency-Key": "8e03978e-40d5-43e8-bc93-6894a57f9324"}
OTHER_KEY = {"Idempotency-Key": "0b5d3c1a-3f0e-4c57-9d3b-1f0a6c1e7a52"}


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


def test_published_at_is_when_the_article_was_posted_unless_given(client: TestClient) -> None:
    given = {field: value for field, value in GIVEN.items() if field != "published_at"}
    started = datetime.now(UTC)

    article = client.post(ARTICLES, json=given, headers=KEY).json()

    assert started <= datetime.fromisoformat(article["published_at"]) <= datetime.now(UTC)
    # 後で送り直しても、日時の違う記事にはならない
    assert client.post(ARTICLES, json=given, headers=KEY).json() == article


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


def test_the_same_post_sent_again_returns_the_first_article(client: TestClient) -> None:
    """返事が届かずに送り直しても、同じ記事が 2 件にならないようにする。"""
    first = client.post(ARTICLES, json=GIVEN, headers=KEY)

    again = client.post(ARTICLES, json=GIVEN, headers=KEY)

    assert again.status_code == 201
    assert again.json() == first.json()
    assert again.headers["location"] == first.headers["location"]
    assert client.get(ARTICLES).json()["total"] == 1


def test_the_same_post_waits_for_the_first_one_to_finish(client: TestClient) -> None:
    with ThreadPoolExecutor() as pool:
        later: list[Future[Any]] = []

        def send_again(_: Session) -> None:
            if not later:
                later.append(pool.submit(client.post, ARTICLES, json=GIVEN, headers=KEY))
                with pytest.raises(TimeoutError):
                    later[0].result(timeout=0.3)

        event.listen(client.app.state.sessions, "before_commit", send_again)  # type: ignore[attr-defined]
        first = client.post(ARTICLES, json=GIVEN, headers=KEY)

        assert later[0].result(timeout=5).json() == first.json()


@pytest.mark.parametrize(
    ("given", "headers"),
    [
        (GIVEN, {}),
        (GIVEN, OTHER_KEY),
        (GIVEN | {"title": "別の題名"}, KEY),  # 番号を使い回しても、別の記事を返さない
    ],
)
def test_other_posts_make_other_articles(
    client: TestClient, given: dict[str, str], headers: dict[str, str]
) -> None:
    client.post(ARTICLES, json=GIVEN, headers=KEY)

    response = client.post(ARTICLES, json=given, headers=headers)

    assert response.json()["title"] == given["title"]
    assert client.get(ARTICLES).json()["total"] == 2


def test_the_same_post_answers_what_the_article_is_now(client: TestClient) -> None:
    first = client.post(ARTICLES, json=GIVEN, headers=KEY).json()
    path = f"{ARTICLES}/{first['id']}"
    edited = client.put(path, json=GIVEN | {"title": "直した題名", "version": 1}).json()

    assert client.post(ARTICLES, json=GIVEN, headers=KEY).json() == edited

    client.delete(path, params={"version": 2})
    assert client.post(ARTICLES, json=GIVEN, headers=KEY).json()["id"] != first["id"]


@pytest.mark.parametrize("headers", [{}, KEY])
def test_a_post_refused_for_another_reason_is_not_taken_for_a_repeat(
    client: TestClient, session: Session, engine: Engine, headers: dict[str, str]
) -> None:
    session.add(Category(name="DevOps"))
    session.commit()
    client.post(ARTICLES, json=GIVEN)

    def delete(*_: Any) -> None:
        with engine.begin() as other:
            other.execute(text("DELETE FROM categories WHERE name = 'DevOps'"))

    event.listen(client.app.state.sessions, "before_flush", delete)  # type: ignore[attr-defined]

    with pytest.raises(IntegrityError):
        client.post(ARTICLES, json=GIVEN | {"category": "DevOps"}, headers=headers)


def test_a_key_that_is_not_a_uuid_is_refused(client: TestClient) -> None:
    response = client.post(ARTICLES, json=GIVEN, headers={"Idempotency-Key": "1"})

    assert mistakes(response) == {"Idempotency-Key": "UUID を入力してください"}
