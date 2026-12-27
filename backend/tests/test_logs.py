import logging
from collections.abc import Iterator
from io import StringIO

import pytest
from conftest import FakeEmbedder
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError

from techinsight import logs
from techinsight.config import Settings
from techinsight.main import create_app


@pytest.fixture
def written() -> Iterator[StringIO]:
    """本番と同じ形で書かれたログ。"""
    stream = StringIO()
    handler = logs.build_handler(stream)
    logger = logging.getLogger("techinsight")
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    yield stream
    logger.setLevel(logging.NOTSET)
    logger.removeHandler(handler)


def test_log_can_be_found_by_the_number_in_the_response(
    client: TestClient, written: StringIO
) -> None:
    number = client.get("/no-such-page").headers["x-request-id"]

    [line] = written.getvalue().splitlines()
    assert line.startswith(f"[{number}] ")
    assert " INFO techinsight.logs: GET /no-such-page 404 " in line


def test_cause_of_an_unexpected_error_can_be_found_by_the_number(
    settings: Settings, written: StringIO
) -> None:
    app = create_app(settings, FakeEmbedder())

    @app.get("/broken")
    def broken() -> None:
        try:
            raise RuntimeError("原因")
        except RuntimeError:
            logging.getLogger("techinsight").exception("失敗した")
            raise

    response = TestClient(app, raise_server_exceptions=False).get("/broken")

    assert response.status_code == 500
    lines = written.getvalue().splitlines()
    assert any(line.endswith("RuntimeError: 原因") for line in lines)
    assert all(line.startswith(f"[{response.headers['x-request-id']}] ") for line in lines)


def test_what_people_search_for_is_not_recorded(client: TestClient, written: StringIO) -> None:
    client.get("/no-such-page", params={"q": "secret"})

    assert "GET /no-such-page 404" in written.getvalue()
    assert "secret" not in written.getvalue()


def test_url_cannot_forge_another_line(client: TestClient, written: StringIO) -> None:
    client.get("/%0A2026-01-01 00:00:00,000 INFO [0123456789ab] forged")

    [line] = written.getvalue().splitlines()
    assert "forged" in line


def test_health_checks_do_not_bury_other_lines(client: TestClient, written: StringIO) -> None:
    client.get("/healthz")
    client.get("/readyz")

    assert written.getvalue() == ""


def test_sql_error_does_not_reveal_what_was_sent(client: TestClient) -> None:
    with (
        client.app.state.sessions() as session,  # type: ignore[attr-defined]
        pytest.raises(ProgrammingError) as raised,
    ):
        session.execute(text("SELECT :value FROM no_such_table"), {"value": "secret"})

    assert "no_such_table" in str(raised.value)
    assert "secret" not in str(raised.value)
