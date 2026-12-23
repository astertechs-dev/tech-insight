"""エラーの応答を、RFC 9457（application/problem+json）の形にそろえる。"""

import logging
from collections.abc import Mapping, Sequence
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from pydantic_core import ErrorDetails
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError
from starlette.exceptions import HTTPException

from techinsight.logs import REQUEST_ID_HEADER, request_id
from techinsight.validation import explain

logger = logging.getLogger(__name__)

MEDIA_TYPE = "application/problem+json"
RETRY_AFTER_SECONDS = 5


class FieldError(BaseModel):
    field: str = Field(description="間違いのある項目の名前")
    message: str = Field(description="どう直せばよいか")


class Problem(BaseModel):
    """`title` と `detail` は、そのまま画面に出せる日本語で書く。"""

    model_config = ConfigDict(json_schema_serialization_defaults_required=True)

    type: str = Field(description="エラーの種類を見分けるための名前")
    title: str = Field(description="何が起きたか")
    status: int = Field(description="HTTP のステータスコード")
    detail: str = Field(description="次に何をすればよいか")
    errors: list[FieldError] = Field(default=[], description="項目ごとの間違い")


class ProblemError(Exception):
    """処理を中止して、この内容を応答にする。"""

    def __init__(self, problem: Problem) -> None:
        super().__init__(problem.title)
        self.problem = problem


def invalid_input(errors: list[FieldError]) -> Problem:
    return Problem(
        type="/problems/invalid-input",
        title="入力に間違いがあります",
        status=422,
        detail="それぞれの項目を直して、もう一度送ってください。",
        errors=errors,
    )


def respond(problem: Problem, headers: Mapping[str, str] | None = None) -> JSONResponse:
    return JSONResponse(
        problem.model_dump(), status_code=problem.status, headers=headers, media_type=MEDIA_TYPE
    )


def _known_problem(_: Request, error: ProblemError) -> JSONResponse:
    return respond(error.problem)


def _invalid_request(_: Request, error: RequestValidationError) -> JSONResponse:
    details: Sequence[ErrorDetails] = error.errors()
    return respond(
        invalid_input([FieldError(field=_field_name(e), message=explain(e)) for e in details])
    )


def _field_name(error: ErrorDetails) -> str:
    """("body", "title") なら title。全体の間違いなら body のように、場所の名前を返す。"""
    place, *names = error["loc"]
    if error["type"] == "json_invalid" or not names:  # json_invalid の 2 つ目は、文字の位置
        return str(place)
    return ".".join(map(str, names))


def _http_error(_: Request, error: HTTPException) -> JSONResponse:
    title, detail = {
        404: ("見つかりません", "URL を確かめてください。"),
        405: ("この操作はできません", "API の説明で、使える操作を確かめてください。"),
    }.get(error.status_code, ("処理できません", "送った内容を確かめてください。"))
    return respond(
        Problem(type="about:blank", title=title, status=error.status_code, detail=detail),
        headers=error.headers,
    )


def _database_unavailable(_: Request, error: Exception) -> JSONResponse:
    # 止まっている間は何度も起きるので、原因だけを 1 行で残す
    cause = " ".join(str(getattr(error, "orig", None) or error).split())
    logger.error("データベースを使えない: %s", cause)
    return respond(
        Problem(
            type="/problems/database-unavailable",
            title="データベースが応答しません",
            status=503,
            detail="止まっているか、混み合っています。少し待ってから、もう一度試してください。",
        ),
        headers={"Retry-After": str(RETRY_AFTER_SECONDS)},
    )


def _unexpected(_: Request, __: Exception) -> JSONResponse:
    """詳しい内容はサーバーがログに残す。応答には、それを探すための番号だけを入れる。"""
    number = request_id.get()
    return respond(
        Problem(
            type="/problems/unexpected",
            title="予期しないエラーが起きました",
            status=500,
            detail=f"繰り返すときは、番号 {number} を管理者に伝えてください。",
        ),
        headers={REQUEST_ID_HEADER: number},
    )


def describe(descriptions: Mapping[int, str]) -> dict[int | str, dict[str, Any]]:
    """API の説明に載せる、エラーの応答の一覧を作る。"""
    return {
        status: {"model": Problem, "description": description}
        for status, description in descriptions.items()
    }


def correct_media_types(schema: dict[str, Any]) -> None:
    """FastAPI はエラーも application/json と説明するので、実際に返す形に直す。"""
    for path in schema["paths"].values():
        for operation in path.values():
            for status, response in operation["responses"].items():
                if status >= "400" and "content" in response:
                    response["content"] = {MEDIA_TYPE: response["content"]["application/json"]}


def install(app: FastAPI) -> None:
    """アプリ全体に、エラーの応答の形を登録する。"""
    app.exception_handler(ProblemError)(_known_problem)
    app.exception_handler(RequestValidationError)(_invalid_request)
    app.exception_handler(HTTPException)(_http_error)
    # つながらない、途中で切れた、時間切れになった、空いている接続がない、のどれも、
    # 待てば直る見込みがあるので 503 で伝える
    app.exception_handler(OperationalError)(_database_unavailable)
    app.exception_handler(PoolTimeoutError)(_database_unavailable)
    app.exception_handler(Exception)(_unexpected)
