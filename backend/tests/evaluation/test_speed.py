"""応答時間を、正しく測れることを確かめる。"""

import re
from threading import Barrier
from typing import Any

import pytest
from conftest import BACKEND, AddArticle
from fastapi.testclient import TestClient

from techinsight.evaluation import speed
from techinsight.evaluation.speed import (
    PEOPLE,
    TIMES,
    measure_operation,
    measure_speed,
    measure_together,
)


def test_every_operation_works_with_the_api(
    client: TestClient, add_searchable: AddArticle, monkeypatch: pytest.MonkeyPatch
) -> None:
    add_searchable("Redis")
    asked = set()

    def get(path: str, **params: str | int) -> Any:
        response = client.get(f"/api/v1{path}", params=params)
        assert response.status_code == 200, response.text
        asked.add(path)
        return response.json()

    monkeypatch.setattr(speed, "TIMES", 2)

    assert len(measure_speed(get)) == 10
    assert asked == {
        "/articles",
        "/articles/facets",
        "/articles/1",
        "/articles/1/related",
        "/search/keyword",
        "/search/semantic",
    }


@pytest.mark.parametrize(
    ("slow", "value", "passed"), [(4, "10 ミリ秒", True), (6, "9000 ミリ秒", False)]
)
def test_operation_fails_when_it_is_slow_again_and_again(
    monkeypatch: pytest.MonkeyPatch, slow: int, value: str, passed: bool
) -> None:
    """100 回のうち `slow` 回だけ遅い。その前の、初めての 1 回も遅いが、数えない。"""
    durations = iter([9.0] * (1 + slow) + [0.01] * (TIMES - slow))
    now = 0.0

    def request(_: int) -> None:
        nonlocal now
        now += next(durations)

    monkeypatch.setattr(speed, "perf_counter", lambda: now)

    measure = measure_operation("一覧", request)

    assert (measure.value, measure.passed) == (value, passed)


@pytest.mark.parametrize(("over", "passed"), [(0, True), (1, False)])
def test_people_can_wait_as_long_as_the_web_server(
    monkeypatch: pytest.MonkeyPatch, over: int, passed: bool
) -> None:
    client = BACKEND.parent / "frontend" / "src" / "lib" / "api" / "client.ts"
    [wait] = re.findall(r"SERVER_TIMEOUT_MS = ([\d_]+);", client.read_text("utf-8"))
    monkeypatch.setattr(speed, "_time", lambda *_: int(wait) + over)

    assert measure_together("意味検索", lambda _: None).passed == passed


def test_people_ask_at_the_same_time() -> None:
    """全員がそろうまで、だれも答えを受け取れないようにする。順番に頼んでいたら、そろわずに失敗する。"""
    everyone = Barrier(PEOPLE, timeout=5)
    asked = []

    def request(number: int) -> None:
        asked.append(number)
        if len(asked) > 1:  # 初めての 1 回は、1 人で頼む
            everyone.wait()

    measure = measure_together("意味検索", request)

    assert measure.passed
    assert sorted(asked[1:]) == list(range(TIMES))
