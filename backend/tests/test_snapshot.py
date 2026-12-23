"""応答を作っている途中でほかの人が書き込んでも、応答の中の値が食い違わないことを確かめる。"""

from typing import Any

import pytest
from conftest import AddArticle, TitleEmbedder
from fastapi.testclient import TestClient
from sqlalchemy import event


@pytest.fixture
def embedder() -> TitleEmbedder:
    return TitleEmbedder()


@pytest.mark.parametrize(
    "path",
    [
        "/articles",
        "/articles/facets",
        "/articles/1/related",
        "/search/keyword?q=期限",
        "/search/semantic?q=期限",
    ],
)
def test_response_is_made_from_one_moment(
    client: TestClient, add_searchable: AddArticle, path: str
) -> None:
    add_searchable("1")
    add_searchable("0.902")
    before = client.get(f"/api/v1{path}")
    assert before.status_code == 200, before.text

    def write(*_: Any) -> None:
        add_searchable("0.903")

    # 応答を作るための問い合わせが 1 つ終わるたびに、ほかの人が記事を加える
    engine = client.app.state.sessions.kw["bind"]  # type: ignore[attr-defined]
    event.listen(engine, "after_cursor_execute", write)

    assert client.get(f"/api/v1{path}").json() == before.json()
