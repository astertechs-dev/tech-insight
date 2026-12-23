import pytest

from techinsight.articles.markdown import to_plain_text


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        ("ふつうの文章。", "ふつうの文章。"),
        ("# 見出し\n\n本文", "見出し\n本文"),
        ("**強調** と `useEffect` と ~~取り消し~~", "強調 と useEffect と 取り消し"),
        ("[公式の説明](https://example.com/docs)", "公式の説明"),
        ("![構成図](diagram.png)", "構成図"),
        ("- 1 つ目\n- 2 つ目", "1 つ目\n2 つ目"),
        ("```python\nprint('hi')\nexit()\n```", "print('hi')\nexit()"),
        ("| 名前 | 値 |\n| --- | --- |\n| a | 1 |", "名前\n値\na\n1"),
        ("途中で\n改行した文", "途中で 改行した文"),
        ("snake_case_name と 3 * 4 * 5", "snake_case_name と 3 * 4 * 5"),
        ("<script>alert(1)</script>", "<script>alert(1)</script>"),
        ("---", ""),
    ],
)
def test_plain_text_keeps_only_what_people_read(source: str, expected: str) -> None:
    assert to_plain_text(source) == expected
