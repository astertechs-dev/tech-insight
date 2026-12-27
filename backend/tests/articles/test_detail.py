from datetime import datetime

from conftest import AddArticle
from fastapi.testclient import TestClient

ARTICLES = "/api/v1/articles"


def test_returns_the_whole_article(client: TestClient, add_article: AddArticle) -> None:
    article = add_article()

    body = client.get(f"{ARTICLES}/{article.id}").json()

    assert datetime.fromisoformat(body.pop("created_at")) == article.created_at
    assert datetime.fromisoformat(body.pop("updated_at")) == article.updated_at
    assert body == {
        "id": article.id,
        "title": "Redis のキャッシュ設計",
        "content": "# 期限\n\n**必ず**付ける。",
        "author": "Sato",
        "category": "Backend",
        "published_at": "2025-01-31T00:00:00Z",
        "version": 1,
    }


def test_missing_article_is_explained(client: TestClient) -> None:
    response = client.get(f"{ARTICLES}/999")

    assert response.status_code == 404
    assert response.json() == {
        "type": "/problems/article-not-found",
        "title": "記事が見つかりません",
        "status": 404,
        "detail": "削除されたか、URL が間違っています。一覧から探し直してください。",
        "errors": [],
    }


def test_wrong_numbers_are_explained(client: TestClient) -> None:
    for number, message in {
        "abc": "整数を入力してください",
        "0": "1 以上の数にしてください",
        str(2**63): f"{2**63} より小さい数にしてください",
    }.items():
        response = client.get(f"{ARTICLES}/{number}")

        assert response.status_code == 422
        assert response.json()["errors"] == [{"field": "article_id", "message": message}]
