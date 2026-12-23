import json

import pytest
from conftest import BACKEND

from techinsight import cli


def test_published_definition_is_up_to_date(capsys: pytest.CaptureFixture[str]) -> None:
    """API を変えて、make types を実行し忘れたら失敗する。"""
    cli.main(["openapi"])

    current = json.loads(capsys.readouterr().out)
    published = json.loads((BACKEND.parent / "docs" / "openapi.json").read_text("utf-8"))
    assert current == published
