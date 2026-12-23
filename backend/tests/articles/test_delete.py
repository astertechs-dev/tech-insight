import pytest
from conftest import AddArticle
from fastapi.testclient import TestClient

ARTICLES = "/api/v1/articles"


@pytest.fixture
def url(add_article: AddArticle) -> str:
    return f"{ARTICLES}/{add_article().id}"


def test_removes_the_article(client: TestClient, url: str) -> None:
    response = client.delete(url, params={"version": 1})

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(url).status_code == 404
    assert client.get(ARTICLES).json()["total"] == 0


def test_refuses_to_delete_what_the_reader_has_not_seen(client: TestClient, url: str) -> None:
    given = {
        "title": "書き直した題名",
        "content": "書き直した本文",
        "author": "Ito",
        "category": "Backend",
        "published_at": "2025-06-01T00:00:00Z",
    }
    client.put(url, json=given | {"version": 1})

    response = client.delete(url, params={"version": 1})

    assert response.status_code == 409
    assert response.json()["type"] == "/problems/article-conflict"
    assert client.get(url).json()["title"] == "書き直した題名"


def test_requires_the_version(client: TestClient, url: str) -> None:
    for params, message in [({}, "入力してください"), ({"version": 0}, "1 以上の数にしてください")]:
        response = client.delete(url, params=params)

        assert response.status_code == 422
        assert response.json()["errors"] == [{"field": "version", "message": message}]
    assert client.get(url).status_code == 200


def test_missing_article_is_explained(client: TestClient) -> None:
    response = client.delete(f"{ARTICLES}/999", params={"version": 1})

    assert response.status_code == 404
    assert response.json()["type"] == "/problems/article-not-found"
