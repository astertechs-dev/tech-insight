"""入力の間違いを、そのまま見せられる日本語で説明する。"""

from pydantic_core import ErrorDetails

_EXPLANATIONS = {
    "missing": "入力してください",
    "string_too_short": "入力してください",
    "string_too_long": "{max_length} 文字以内で入力してください",
    "int_parsing": "整数を入力してください",
    "greater_than": "{gt} より大きい数にしてください",
    "less_than": "{lt} より小さい数にしてください",
}


def explain(error: ErrorDetails) -> str:
    """独自に決めた間違い（`PydanticCustomError`）は、もとの説明が日本語なのでそのまま使う。"""
    explanation = _EXPLANATIONS.get(error["type"])
    return explanation.format(**error.get("ctx", {})) if explanation else error["msg"]
