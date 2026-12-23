from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from techinsight.articles.models import Category

ARTICLES = "/api/v1/articles"

GIVEN = {
    "title": "Redis のキャッシュ設計",
    "content": "# 期限\n\n**必ず**付ける。",
    "author": "Sato",
    "category": "Backend",
    "published_at": "2025-01-31T09:00:00+09:00",
}


@pytest.fixture(autouse=True)
def categories(session: Session) -> None:
    session.add_all([Category(name="Backend"), Category(name="Frontend")])
    session.commit()


def post(client: TestClient, **changes: str) -> dict[str, Any]:
    response = client.post(ARTICLES, json=GIVEN | changes)
    assert response.status_code == 201, response.text
    article: dict[str, Any] = response.json()
    return article


def titles(client: TestClient, **params: str | int) -> list[str]:
    response = client.get(ARTICLES, params=params)
    assert response.status_code == 200, response.text
    return [item["title"] for item in response.json()["items"]]


def errors(response: Any) -> dict[str, str]:
    assert response.status_code == 422, response.text
    assert response.headers["content-type"] == "application/problem+json"
    return {error["field"]: error["message"] for error in response.json()["errors"]}


class TestList:
    def test_sorts_by_publication_date(self, client: TestClient) -> None:
        post(client, title="中", published_at="2025-02-01T00:00Z")
        post(client, title="新", published_at="2025-03-01T00:00Z")
        post(client, title="古", published_at="2025-01-01T00:00Z")

        assert titles(client) == ["新", "中", "古"]
        assert titles(client, sort="oldest") == ["古", "中", "新"]

    def test_pages_never_repeat_or_skip_articles(self, client: TestClient) -> None:
        """公開日時がすべて同じでも、順番がページごとに変わらない。"""
        for number in range(5):
            post(client, title=f"記事 {number}")

        pages = [titles(client, page=page, per_page=2) for page in (1, 2, 3, 4)]

        assert pages == [["記事 4", "記事 3"], ["記事 2", "記事 1"], ["記事 0"], []]

    def test_filters_by_category_and_author(self, client: TestClient) -> None:
        post(client, title="A", category="Backend", author="Sato")
        post(client, title="B", category="Backend", author="Ito")
        post(client, title="C", category="Frontend", author="Sato")

        assert titles(client, category="Backend") == ["B", "A"]
        assert titles(client, author="Sato") == ["C", "A"]
        assert titles(client, category="Backend", author="Sato") == ["A"]
        assert titles(client, category="ない") == []

    def test_items_carry_an_excerpt_and_the_total(self, client: TestClient) -> None:
        article = post(client)
        post(client, content="長い文章。" * 100)

        body = client.get(ARTICLES, params={"per_page": 1, "page": 2}).json()

        assert body["total"] == 2
        assert body["items"] == [
            {
                "id": article["id"],
                "title": "Redis のキャッシュ設計",
                "excerpt": "期限 必ず付ける。",
                "author": "Sato",
                "category": "Backend",
                "published_at": "2025-01-31T00:00:00Z",
            }
        ]
        assert len(client.get(ARTICLES).json()["items"][0]["excerpt"]) == 200

    def test_explains_wrong_parameters(self, client: TestClient) -> None:
        params = {"page": "0", "per_page": "101", "sort": "popular", "categry": "Backend"}

        assert errors(client.get(ARTICLES, params=params)) == {
            "page": "1 以上の数にしてください",
            "per_page": "100 以下の数にしてください",
            "sort": "newest、oldest のどれかにしてください",
            "categry": "この名前の項目はありません",
        }


class TestFacets:
    def test_counts_what_switching_would_show(self, client: TestClient) -> None:
        post(client, category="Backend", author="Sato")
        post(client, category="Backend", author="Ito")
        post(client, category="Frontend", author="Sato")

        body = client.get(f"{ARTICLES}/facets", params={"category": "Backend"}).json()

        assert body == {
            "categories": [{"name": "Backend", "count": 2}, {"name": "Frontend", "count": 1}],
            "authors": [{"name": "Ito", "count": 1}, {"name": "Sato", "count": 1}],
        }

    def test_offers_categories_without_articles(self, client: TestClient) -> None:
        assert client.get(f"{ARTICLES}/facets").json() == {
            "categories": [{"name": "Backend", "count": 0}, {"name": "Frontend", "count": 0}],
            "authors": [],
        }


class TestCreate:
    def test_returns_the_stored_article(self, client: TestClient) -> None:
        response = client.post(ARTICLES, json=GIVEN | {"title": "  前後の空白  "})

        article = response.json()
        assert response.status_code == 201
        assert response.headers["location"] == f"{ARTICLES}/{article['id']}"
        assert article["title"] == "前後の空白"
        assert article["content"] == GIVEN["content"]
        assert article["published_at"] == "2025-01-31T00:00:00Z"
        assert article["version"] == 1
        assert client.get(response.headers["location"]).json() == article

    def test_explains_each_mistake(self, client: TestClient) -> None:
        given = {"title": "あ" * 201, "content": " \n", "author": "\0", "published_at": "昨日"}

        assert errors(client.post(ARTICLES, json=given)) == {
            "title": "200 文字以内で入力してください",
            "content": "入力してください",
            "author": "使えない文字（NUL）が含まれています",
            "category": "入力してください",
            "published_at": "2026-01-31T09:00 のような形の日時を入力してください",
        }

    def test_accepts_only_known_categories(self, client: TestClient) -> None:
        response = client.post(ARTICLES, json=GIVEN | {"category": "Backends"})

        assert errors(response) == {"category": "登録されているカテゴリから選んでください"}

    @pytest.mark.parametrize(
        ("body", "message"),
        [
            ('{"title": ', "JSON として読めません"),
            ("[]", "項目と値の組で送ってください"),
            ("", "入力してください"),
        ],
    )
    def test_explains_unreadable_bodies(self, client: TestClient, body: str, message: str) -> None:
        response = client.post(ARTICLES, content=body, headers={"Content-Type": "application/json"})

        assert errors(response) == {"body": message}

    @pytest.mark.parametrize("value", ["\\ud800", 1, None, 1.5, [], {}])
    def test_rejects_values_that_are_not_text(self, client: TestClient, value: Any) -> None:
        response = client.post(ARTICLES, json=GIVEN | {"title": value, "published_at": value})

        assert set(errors(response)) >= {"published_at"}


class TestUpdate:
    def test_replaces_everything_and_advances_the_version(self, client: TestClient) -> None:
        article = post(client)
        change = GIVEN | {"title": "書き直した", "content": "新しい本文", "category": "Frontend"}

        updated = client.put(
            f"{ARTICLES}/{article['id']}", json=change | {"version": article["version"]}
        ).json()

        assert updated["title"] == "書き直した"
        assert updated["category"] == "Frontend"
        assert updated["version"] == 2
        assert updated["created_at"] == article["created_at"]
        assert updated["updated_at"] > article["updated_at"]
        assert client.get(ARTICLES).json()["items"][0]["excerpt"] == "新しい本文"

    def test_refuses_to_overwrite_a_newer_version(self, client: TestClient) -> None:
        url = f"{ARTICLES}/{post(client)['id']}"
        client.put(url, json=GIVEN | {"title": "先の更新", "version": 1})

        response = client.put(url, json=GIVEN | {"title": "後の更新", "version": 1})

        assert response.status_code == 409
        assert response.json()["title"] == "ほかの人が先に更新しています"
        assert client.get(url).json()["title"] == "先の更新"

    def test_notices_an_update_that_is_still_being_written(
        self, client: TestClient, session: Session
    ) -> None:
        url = f"{ARTICLES}/{post(client)['id']}"
        session.execute(text("UPDATE articles SET title = '先の更新', version = 2"))

        with ThreadPoolExecutor() as pool:
            later = pool.submit(client.put, url, json=GIVEN | {"version": 1})
            with pytest.raises(TimeoutError):  # 先の書き込みが終わるまで待つ
                later.result(timeout=0.3)
            session.commit()

            assert later.result(timeout=5).status_code == 409
        assert client.get(url).json()["title"] == "先の更新"

    def test_requires_the_version(self, client: TestClient) -> None:
        response = client.put(f"{ARTICLES}/{post(client)['id']}", json=GIVEN)

        assert errors(response) == {"version": "入力してください"}


class TestDelete:
    def test_removes_the_article(self, client: TestClient) -> None:
        url = f"{ARTICLES}/{post(client)['id']}"

        assert client.delete(url, params={"version": 1}).status_code == 204
        assert client.get(url).status_code == 404

    def test_refuses_to_delete_what_the_reader_has_not_seen(self, client: TestClient) -> None:
        url = f"{ARTICLES}/{post(client)['id']}"
        client.put(url, json=GIVEN | {"title": "書き直した", "version": 1})

        assert client.delete(url, params={"version": 1}).status_code == 409
        assert client.get(url).status_code == 200

    def test_requires_the_version(self, client: TestClient) -> None:
        url = f"{ARTICLES}/{post(client)['id']}"

        assert errors(client.delete(url)) == {"version": "入力してください"}
        assert errors(client.delete(url, params={"version": 0})) == {
            "version": "1 以上の数にしてください"
        }


@pytest.mark.parametrize("method", ["get", "put", "delete"])
def test_missing_articles_are_explained(client: TestClient, method: str) -> None:
    options = {"json": GIVEN | {"version": 1}} if method == "put" else {"params": {"version": 1}}

    response = client.request(method, f"{ARTICLES}/999", **options)

    assert response.status_code == 404
    assert response.json() == {
        "type": "/problems/article-not-found",
        "title": "記事が見つかりません",
        "status": 404,
        "detail": "削除されたか、URL が間違っています。",
        "errors": [],
    }
