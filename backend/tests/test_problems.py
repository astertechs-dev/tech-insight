import json
import logging

import pytest
from conftest import BACKEND
from fastapi.testclient import TestClient

from techinsight import cli
from techinsight.config import Settings
from techinsight.main import create_app


@pytest.mark.parametrize(
    ("method", "path", "status", "title"),
    [
        ("GET", "/no-such-page", 404, "見つかりません"),
        ("PATCH", "/api/v1/articles", 405, "この操作はできません"),
    ],
)
def test_framework_errors_have_the_same_shape(
    client: TestClient, method: str, path: str, status: int, title: str
) -> None:
    response = client.request(method, path)

    assert response.status_code == status
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["title"] == title


def test_unexpected_errors_hide_details_but_can_be_traced(
    settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    app = create_app(settings)

    @app.get("/broken")
    def broken() -> None:
        raise RuntimeError("秘密の値")

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/broken")

    number = response.headers["x-request-id"]
    assert response.status_code == 500
    assert response.headers["content-type"] == "application/problem+json"
    assert number in response.json()["detail"]
    assert "秘密の値" not in response.text


def test_requests_are_logged_except_health_checks(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO, logger="techinsight.logs"):
        client.get("/healthz")
        client.get("/api/v1/articles")

    lines = [record.getMessage() for record in caplog.records if record.name == "techinsight.logs"]
    assert len(lines) == 1
    assert lines[0].startswith("GET /api/v1/articles 200 ")


def test_published_definition_is_up_to_date(capsys: pytest.CaptureFixture[str]) -> None:
    """API を変えて、make types を実行し忘れたら失敗する。"""
    cli.main(["openapi"])

    current = json.loads(capsys.readouterr().out)
    published = json.loads((BACKEND.parent / "docs" / "openapi.json").read_text("utf-8"))
    assert current == published
