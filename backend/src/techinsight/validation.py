"""入力の間違いを、そのまま見せられる日本語で説明する。"""

from pydantic_core import ErrorDetails

_EXPLANATIONS = {
    "missing": "入力してください",
    "string_too_short": "入力してください",
    "string_too_long": "{max_length} 文字以内で入力してください",
    "string_type": "文字列で入力してください",
    "string_unicode": "使えない文字が含まれています",
    "int_type": "整数を入力してください",
    "int_parsing": "整数を入力してください",
    "int_from_float": "整数を入力してください",
    "int_parsing_size": "数が大きすぎます",
    "greater_than": "{gt} より大きい数にしてください",
    "greater_than_equal": "{ge} 以上の数にしてください",
    "less_than": "{lt} より小さい数にしてください",
    "less_than_equal": "{le} 以下の数にしてください",
    "literal_error": "{expected} のどれかにしてください",
    "extra_forbidden": "この名前の項目はありません",
    "json_invalid": "JSON として読めません",
    "model_attributes_type": "項目と値の組で送ってください",
}


def explain(error: ErrorDetails) -> str:
    """独自に決めた間違い（`PydanticCustomError`）は、もとの説明が日本語なのでそのまま使う。"""
    explanation = _EXPLANATIONS.get(error["type"])
    if explanation is None:
        return error["msg"]
    context = {name: str(value) for name, value in error.get("ctx", {}).items()}
    if "expected" in context:  # 'a', 'b' or 'c' という英語の並べ方を、a、b、c に直す
        context["expected"] = (
            context["expected"].replace(" or ", "、").replace(", ", "、").replace("'", "")
        )
    return explanation.format(**context)
