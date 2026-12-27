from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, text
from sqlalchemy.orm import Session

from techinsight.articles.models import Category
from techinsight.embedding.store import delete_unused

ARTICLES = "/api/v1/articles"

GIVEN = {
    "title": "Redis のキャッシュ設計",
    "content": "# 期限\n\n**必ず**付ける。",
    "author": "Sato",
    "category": "Backend",
    "published_at": "2025-01-31T09:00",
}
KEY = {"Idempotency-Key": "8e03978e-40d5-43e8-bc93-6894a57f9324"}


@pytest.fixture(autouse=True)
def category(session: Session) -> None:
    session.add(Category(name="Backend"))
    session.commit()


@pytest.fixture
def article(client: TestClient) -> Any:
    """1 度書き換えてから、消した記事。消す前の内容を答える。"""
    posted = client.post(ARTICLES, json=GIVEN).json()
    url = f"{ARTICLES}/{posted['id']}"
    article = client.put(url, json=GIVEN | {"author": "Ito", "version": 1}).json()
    assert client.delete(url, params={"version": 2}).status_code == 204
    return article


def restore(client: TestClient, article_id: int) -> Any:
    return client.put(f"{ARTICLES}/{article_id}/restore")


def test_brings_the_article_back_as_it_was(client: TestClient, article: Any) -> None:
    """番号も版も、消す前と同じにする。版が戻ると、古い内容を開いていた人が、気づかずに上書きする。"""
    response = restore(client, article["id"])

    assert response.status_code == 200
    assert response.json() == article
    assert client.get(f"{ARTICLES}/{article['id']}").json() == article
    assert client.get(ARTICLES).json()["total"] == 1


def test_can_be_found_by_meaning_again(client: TestClient, engine: Engine, article: Any) -> None:
    """使われなくなったベクトルは、裏側で片付けられる。その後で戻しても、すぐに見つかるようにする。"""
    with Session(engine) as session:
        delete_unused(session)
        session.commit()

    restore(client, article["id"])

    found = client.get("/api/v1/search/semantic", params={"q": "Redis"}).json()
    assert [hit["article"]["id"] for hit in found["items"]] == [article["id"]]
    assert found["pending"] == 0


def test_restoring_again_returns_the_article_as_it_is_now(client: TestClient, article: Any) -> None:
    """返事が届かずに送り直しても、その間にほかの人が書き換えた内容を、消した時点のものに戻さない。"""
    restore(client, article["id"])
    now = client.put(
        f"{ARTICLES}/{article['id']}", json=GIVEN | {"title": "書き直した題名", "version": 2}
    ).json()

    response = restore(client, article["id"])

    assert response.status_code == 200
    assert response.json() == now


def test_two_people_can_restore_it_at_the_same_time(client: TestClient, article: Any) -> None:
    with ThreadPoolExecutor() as pool:
        later: list[Future[Any]] = []

        def restore_too(_: Session) -> None:
            if not later:
                later.append(pool.submit(restore, client, article["id"]))
                with pytest.raises(TimeoutError):
                    later[0].result(timeout=0.3)

        event.listen(client.app.state.sessions, "before_commit", restore_too)  # type: ignore[attr-defined]
        first = restore(client, article["id"])

        assert later[0].result(timeout=5).json() == first.json() == article


def test_the_number_is_not_given_to_another_article(client: TestClient, article: Any) -> None:
    other = client.post(ARTICLES, json=GIVEN).json()

    assert other["id"] != article["id"]
    assert restore(client, article["id"]).json() == article
    assert client.post(ARTICLES, json=GIVEN).json()["id"] not in {article["id"], other["id"]}


def post_and_delete(client: TestClient) -> Any:
    """番号を付けて投稿した後に、消した記事。消す前の内容を答える。"""
    article = client.post(ARTICLES, json=GIVEN, headers=KEY).json()
    client.delete(f"{ARTICLES}/{article['id']}", params={"version": 1})
    return article


def test_the_same_post_sent_again_still_returns_the_restored_article(client: TestClient) -> None:
    """公開の返事が届かないまま、一覧で見つけて消し、元に戻してから、もう一度公開することがある。"""
    article = post_and_delete(client)
    restore(client, article["id"])

    assert client.post(ARTICLES, json=GIVEN, headers=KEY).json() == article
    assert client.get(ARTICLES).json()["total"] == 1


def test_can_be_restored_after_the_same_post_made_another_article(client: TestClient) -> None:
    article = post_and_delete(client)
    another = client.post(ARTICLES, json=GIVEN, headers=KEY).json()

    assert restore(client, article["id"]).json() == article
    assert client.post(ARTICLES, json=GIVEN, headers=KEY).json() == another
    assert client.get(ARTICLES).json()["total"] == 2


def test_can_be_restored_while_the_same_post_is_being_saved(client: TestClient) -> None:
    article = post_and_delete(client)
    with ThreadPoolExecutor() as pool:
        later: list[Future[Any]] = []

        def restore_too(_: Session) -> None:
            if not later:
                later.append(pool.submit(restore, client, article["id"]))
                with pytest.raises(TimeoutError):
                    later[0].result(timeout=0.3)

        event.listen(client.app.state.sessions, "before_commit", restore_too)  # type: ignore[attr-defined]
        another = client.post(ARTICLES, json=GIVEN, headers=KEY).json()

        assert later[0].result(timeout=5).json() == article
    assert client.post(ARTICLES, json=GIVEN, headers=KEY).json() == another


def test_can_be_deleted_and_restored_again(client: TestClient, article: Any) -> None:
    restore(client, article["id"])
    client.delete(f"{ARTICLES}/{article['id']}", params={"version": 2})

    assert restore(client, article["id"]).json() == article


@pytest.mark.parametrize(("days", "status"), [(29, 200), (31, 404)])
def test_is_kept_for_30_days(
    client: TestClient, engine: Engine, article: Any, days: int, status: int
) -> None:
    """古いものは、次にだれかが記事を消したときに、一緒に片付ける。"""
    with engine.begin() as connection:
        connection.execute(
            text("UPDATE deleted_articles SET deleted_at = now() - :days * interval '1 day'"),
            {"days": days},
        )
    other = client.post(ARTICLES, json=GIVEN).json()
    client.delete(f"{ARTICLES}/{other['id']}", params={"version": 1})

    assert restore(client, article["id"]).status_code == status
    assert restore(client, other["id"]).status_code == 200


def test_pages_of_other_sites_cannot_restore_it(client: TestClient, article: Any) -> None:
    """本文のない POST は、ほかのサイトのページからでも、ブラウザーが確かめずに送る。"""
    assert client.post(f"{ARTICLES}/{article['id']}/restore").status_code == 405
    assert client.get(f"{ARTICLES}/{article['id']}").status_code == 404


def test_missing_article_is_explained(client: TestClient) -> None:
    response = restore(client, 999)

    assert response.status_code == 404
    assert response.json()["type"] == "/problems/article-not-found"
