"""入力の間違いを、そのまま見せられる日本語で説明する。"""

from typing import get_args

from pydantic_core import ErrorDetails
from pydantic_core.core_schema import ErrorType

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
    "uuid_parsing": "UUID を入力してください",
    "json_invalid": "JSON として読めません",
    "model_attributes_type": "項目と値の組で送ってください",
}


_BUILT_IN = frozenset(get_args(ErrorType))


def explain(error: ErrorDetails) -> str:
    kind = error["type"]
    if kind not in _BUILT_IN:  # 自分で決めた間違い（`PydanticCustomError`）は、もとの説明が日本語
        return error["msg"]
    if kind == "model_attributes_type" and isinstance(error["input"], bytes):
        return "Content-Type に application/json を指定してください"

    context = {name: str(value) for name, value in error.get("ctx", {}).items()}
    if "expected" in context:  # 'a', 'b' or 'c' という英語の並べ方を、a、b、c に直す
        context["expected"] = (
            context["expected"].replace(" or ", "、").replace(", ", "、").replace("'", "")
        )
    return _EXPLANATIONS.get(kind, "正しい値を入力してください").format(**context)
