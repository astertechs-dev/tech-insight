from collections.abc import Iterator
from typing import Annotated, Any

import pytest
from conftest import FakeEmbedder
from fastapi import Path
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, StringConstraints

from techinsight.config import Settings
from techinsight.main import create_app

JSON = {"Content-Type": "application/json"}


class Sample(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, StringConstraints(max_length=5)]
    size: int = 0


@pytest.fixture
def sample(settings: Settings) -> Iterator[TestClient]:
    """入力を受け取る操作と、必ず失敗する操作を加えた API。"""
    app = create_app(settings, FakeEmbedder(), backfill=False)

    @app.post("/samples")
    def create(given: Sample) -> Sample:
        return given

    @app.get("/samples/{number}")
    def read(number: Annotated[int, Path(ge=1)]) -> int:
        return number

    @app.get("/broken")
    def fail() -> None:
        raise RuntimeError("秘密の値")

    with TestClient(app, raise_server_exceptions=False) as client:
        yield client


def problem(response: Any, status: int) -> dict[str, Any]:
    assert response.status_code == status, response.text
    assert response.headers["content-type"] == "application/problem+json"
    body: dict[str, Any] = response.json()
    assert body["status"] == status
    return body


def test_wrong_urls_and_operations_are_explained(sample: TestClient) -> None:
    assert problem(sample.get("/no-such-page"), 404)["title"] == "見つかりません"
    assert problem(sample.patch("/samples"), 405)["title"] == "この操作はできません"


@pytest.mark.parametrize(
    ("body", "errors"),
    [
        ('{"name": "あいうえおか"}', {"name": "5 文字以内で入力してください"}),
        (
            '{"size": "大", "nam": ""}',
            {
                "name": "入力してください",
                "size": "整数を入力してください",
                "nam": "この名前の項目はありません",
            },
        ),
        ('{"name": "a", "size": 1e400}', {"size": "正しい値を入力してください"}),
        ('{"name": ', {"body": "JSON として読めません"}),
        ("[]", {"body": "項目と値の組で送ってください"}),
        ("", {"body": "入力してください"}),
    ],
)
def test_every_mistake_is_explained_by_field(
    sample: TestClient, body: str, errors: dict[str, str]
) -> None:
    explained = problem(sample.post("/samples", content=body, headers=JSON), 422)

    assert explained["type"] == "/problems/invalid-input"
    assert {error["field"]: error["message"] for error in explained["errors"]} == errors


def test_missing_content_type_is_pointed_out(sample: TestClient) -> None:
    [error] = problem(sample.post("/samples", content='{"name": "a"}'), 422)["errors"]

    assert error["message"] == "Content-Type に application/json を指定してください"


def test_wrong_encoding_is_pointed_out(sample: TestClient) -> None:
    response = sample.post("/samples", content='{"name": "題名"}'.encode("cp932"), headers=JSON)

    assert "UTF-8" in problem(response, 400)["detail"]


def test_mistakes_in_the_url_are_explained(sample: TestClient) -> None:
    [error] = problem(sample.get("/samples/0"), 422)["errors"]

    assert error == {"field": "number", "message": "1 以上の数にしてください"}


def test_unexpected_errors_hide_details_but_can_be_traced(sample: TestClient) -> None:
    response = sample.get("/broken")

    assert response.headers["x-request-id"] in problem(response, 500)["detail"]
    assert "秘密の値" not in response.text


def test_definition_tells_the_real_media_type(client: TestClient) -> None:
    responses = client.get("/openapi.json").json()["paths"]["/readyz"]["get"]["responses"]

    assert list(responses["200"]["content"]) == ["application/json"]
    assert list(responses["503"]["content"]) == ["application/problem+json"]
