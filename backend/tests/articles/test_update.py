from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import pytest
from conftest import AddArticle
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, text
from sqlalchemy.orm import Session

ARTICLES = "/api/v1/articles"

GIVEN = {
    "title": "書き直した題名",
    "content": "書き直した本文",
    "author": "Ito",
    "category": "Frontend",
    "published_at": "2025-06-01T00:00:00Z",
    "version": 1,
}


@pytest.fixture
def url(add_article: AddArticle) -> str:
    return f"{ARTICLES}/{add_article().id}"


def test_replaces_everything_and_advances_the_version(client: TestClient, url: str) -> None:
    before = client.get(url).json()

    after = client.put(url, json=GIVEN).json()

    assert client.get(url).json() == after
    assert datetime.fromisoformat(after.pop("updated_at")) > datetime.fromisoformat(
        before["updated_at"]
    )
    assert after == GIVEN | {"id": before["id"], "created_at": before["created_at"], "version": 2}
    assert client.get(ARTICLES).json()["items"][0]["excerpt"] == "書き直した本文"


def test_refuses_to_overwrite_a_newer_version(client: TestClient, url: str) -> None:
    client.put(url, json=GIVEN | {"title": "先の更新"})

    response = client.put(url, json=GIVEN | {"title": "後の更新"})

    assert response.status_code == 409
    assert response.json() == {
        "type": "/problems/article-conflict",
        "title": "読み込んだ後に、この記事が更新されています",
        "status": 409,
        "detail": "今回の操作は反映していません。最新の内容を読み込んで、確かめてください。",
        "errors": [],
    }
    assert client.get(url).json()["title"] == "先の更新"


def test_notices_an_update_that_is_still_being_written(
    client: TestClient, session: Session, url: str
) -> None:
    session.execute(text("UPDATE articles SET title = '先の更新', version = 2"))

    with ThreadPoolExecutor() as pool:
        later = pool.submit(client.put, url, json=GIVEN)
        with pytest.raises(TimeoutError):  # 先の書き込みが終わるまで待つ
            later.result(timeout=0.3)
        session.commit()

        assert later.result(timeout=5).status_code == 409
    assert client.get(url).json()["title"] == "先の更新"


def test_answer_never_contains_what_someone_else_saved(
    client: TestClient, engine: Engine, url: str
) -> None:
    """混ざると、受け取った版で次の保存をしたときに、ほかの人の更新を上書きできてしまう。"""

    def update(_: Session) -> None:
        with engine.begin() as other:
            other.execute(text("UPDATE articles SET title = '直後の更新', version = version + 1"))

    event.listen(client.app.state.sessions, "after_commit", update)  # type: ignore[attr-defined]

    saved = client.put(url, json=GIVEN).json()

    assert (saved["title"], saved["version"]) == (GIVEN["title"], 2)


def test_requires_every_field_and_the_version(client: TestClient, url: str) -> None:
    """投稿では省ける公開日時も、省くと、書き換えた日時に変わってしまう。"""
    response = client.put(url, json={})

    assert response.status_code == 422
    assert response.json()["errors"] == [
        {"field": field, "message": "入力してください"} for field in GIVEN
    ]


def test_missing_article_is_explained(client: TestClient) -> None:
    response = client.put(f"{ARTICLES}/999", json=GIVEN)

    assert response.status_code == 404
    assert response.json()["type"] == "/problems/article-not-found"
