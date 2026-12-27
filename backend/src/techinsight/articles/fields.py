"""記事の項目の決まり。API の入力でも、CSV の取り込みでも、同じものを使う。"""

from datetime import UTC, datetime, timedelta, timezone
from typing import Annotated, Any

from pydantic import AfterValidator, BeforeValidator, StringConstraints
from pydantic_core import PydanticCustomError

JST = timezone(timedelta(hours=9), "JST")


def require_text(value: str) -> str:
    """空白だけの文字列と、データベースに入れられない文字を断る。"""
    if not value.strip():
        raise PydanticCustomError("blank", "入力してください")
    if "\0" in value:  # PostgreSQL の文字列には入れられない
        raise PydanticCustomError("nul_character", "使えない文字（NUL）が含まれています")
    return value


def _parse_datetime(value: Any) -> datetime:
    """ISO 8601 の日時だけを受け付け、UTC に直す。タイムゾーンがなければ、日本時間とみなす。

    範囲の年も、絞り込みの年と同じように、日本時間で数える。
    """
    try:
        parsed = value if isinstance(value, datetime) else datetime.fromisoformat(value)
    except TypeError, ValueError:
        raise PydanticCustomError(
            "datetime_format", "2026-01-31T09:00 のような形の日時を入力してください"
        ) from None
    if 1969 <= parsed.year <= 2100:  # 西暦 1 年や 9999 年は、日本時間に直せないことがある
        local = parsed.astimezone(JST) if parsed.tzinfo else parsed.replace(tzinfo=JST)
        if 1970 <= local.year <= 2099:
            return local.astimezone(UTC)
    raise PydanticCustomError("datetime_range", "1970 年から 2099 年までの日時にしてください")


Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    AfterValidator(require_text),
]
# 行の始めの空白にも意味があるので、前後の空白を取り除かない
Content = Annotated[
    str, StringConstraints(min_length=1, max_length=100_000), AfterValidator(require_text)
]
Author = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=100),
    AfterValidator(require_text),
]
CategoryName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=50),
    AfterValidator(require_text),
]
PublishedAt = Annotated[datetime, BeforeValidator(_parse_datetime)]
