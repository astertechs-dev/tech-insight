import logging
from collections.abc import Iterator
from io import StringIO

import pytest
from fastapi.testclient import TestClient

from techinsight import logs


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
    assert f" INFO [{number}] techinsight.logs: GET /no-such-page 404 " in line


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
