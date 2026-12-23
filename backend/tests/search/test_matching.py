"""探した語に一致した部分を、元の文章の表記のまま取り出せることを確かめる。"""

import pytest

from techinsight.search.matching import excerpt, mark
from techinsight.search.schemas import TextPart


def shown(parts: list[TextPart]) -> str:
    """一致した部分を【】で囲んで、1 つの文章に戻す。"""
    return "".join(f"【{part.text}】" if part.matched else part.text for part in parts)


@pytest.mark.parametrize(
    ("text", "words", "expected"),
    [
        pytest.param("Redis と redis", ["redis"], "【Redis】 と 【redis】", id="大文字と小文字"),
        pytest.param("ＲＥＤＩＳの設計", ["redis"], "【ＲＥＤＩＳ】の設計", id="全角の英字"),
        pytest.param("ﾛｸﾞを見る", ["ログ"], "【ﾛｸﾞ】を見る", id="濁点が分かれた半角カナ"),
        pytest.param("10㌔先まで", ["ロ先"], "10【㌔先】まで", id="2 文字に直る 1 文字"),
        pytest.param("キャッシュの設計", ["ッシ"], "キャ【ッシ】ュの設計", id="語の一部"),
        pytest.param("Go と Google", ["go", "google"], "【Go】 と 【Google】", id="長い語を優先"),
        pytest.param("a+b (c)", ["+b", "(c)"], "a【+b】 【(c)】", id="記号を含む語"),
        pytest.param("一致しない", ["redis"], "一致しない", id="一致しない"),
    ],
)
def test_marks_matches_in_the_original_spelling(text: str, words: list[str], expected: str) -> None:
    parts = mark(text, words)

    assert shown(parts) == expected
    assert "".join(part.text for part in parts) == text


def test_excerpt_starts_a_little_before_the_first_match() -> None:
    text = "Introduction\n" + "word " * 100 + "then Redis keeps the cache. " + "word " * 100

    parts = excerpt(text, ["redis"])

    assert shown(parts).startswith("…word word word word word word then 【Redis】 keeps the cache.")
    assert len("".join(part.text for part in parts)) == len("…") + 200


def test_excerpt_starts_from_the_beginning_when_the_match_is_near() -> None:
    assert shown(excerpt("Redis\nの使い方", ["redis"])) == "【Redis】 の使い方"
    assert (
        shown(excerpt("題名だけに一致した記事の本文", ["redis"])) == "題名だけに一致した記事の本文"
    )


def test_excerpt_shows_that_earlier_lines_are_left_out() -> None:
    assert shown(excerpt("始めの行\nRedis の行", ["redis"])) == "…【Redis】 の行"
