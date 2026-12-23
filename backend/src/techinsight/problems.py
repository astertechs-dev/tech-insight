"""エラーの応答を、RFC 9457（application/problem+json）の形にそろえる。"""

import logging
from collections.abc import Mapping

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError

logger = logging.getLogger(__name__)

RETRY_AFTER_SECONDS = 5


class Problem(BaseModel):
    """`title` と `detail` は、そのまま画面に出せる日本語で書く。"""

    type: str = Field(description="エラーの種類を見分けるための名前")
    title: str = Field(description="何が起きたか")
    status: int = Field(description="HTTP のステータスコード")
    detail: str = Field(description="次に何をすればよいか")


def respond(problem: Problem, headers: Mapping[str, str] | None = None) -> JSONResponse:
    return JSONResponse(
        problem.model_dump(),
        status_code=problem.status,
        headers=headers,
        media_type="application/problem+json",
    )


def _database_unavailable(request: Request, error: Exception) -> JSONResponse:
    # 止まっている間は何度も起きるので、原因だけを 1 行で残す
    cause = " ".join(str(getattr(error, "orig", None) or error).split())
    logger.error("データベースを使えない: %s %s: %s", request.method, request.url.path, cause)
    return respond(
        Problem(
            type="/problems/database-unavailable",
            title="データベースが応答しません",
            status=503,
            detail="止まっているか、混み合っています。少し待ってから、もう一度試してください。",
        ),
        headers={"Retry-After": str(RETRY_AFTER_SECONDS)},
    )


def install(app: FastAPI) -> None:
    """アプリ全体に、エラーの応答の形を登録する。"""
    # つながらない、途中で切れた、時間切れになった、空いている接続がない、のどれも、
    # 待てば直る見込みがあるので 503 で伝える
    app.add_exception_handler(OperationalError, _database_unavailable)
    app.add_exception_handler(PoolTimeoutError, _database_unavailable)
