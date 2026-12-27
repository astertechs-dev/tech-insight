"""ログの形と、要求 1 件ごとの記録。"""

import logging
from contextvars import ContextVar
from time import perf_counter
from typing import TextIO
from urllib.parse import quote
from uuid import uuid4

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)

REQUEST_ID_HEADER = "X-Request-ID"
# 動いているかを見張るために、くり返し呼ばれる。残すと大事な記録が埋もれる
_QUIET_PATHS = {"/healthz", "/readyz"}

request_id: ContextVar[str] = ContextVar("request_id", default="-")


def configure() -> None:
    """サーバー（uvicorn）が出すログも含めて、同じ形にそろえる。"""
    logging.basicConfig(level=logging.INFO, handlers=[build_handler()], force=True)
    for name in ("uvicorn", "uvicorn.error"):
        server = logging.getLogger(name)
        server.handlers.clear()
        server.propagate = True


def build_handler(stream: TextIO | None = None) -> logging.Handler:
    handler = logging.StreamHandler(stream)
    handler.setFormatter(_NumberedFormatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    return handler


class _NumberedFormatter(logging.Formatter):
    """どの行にも要求の番号を付ける。番号で探すだけで、エラーの原因の行まで見つかる。"""

    def format(self, record: logging.LogRecord) -> str:
        number = request_id.get()
        return "\n".join(f"[{number}] {line}" for line in super().format(record).split("\n"))


class RequestLog:
    """要求 1 件につき 1 行を残し、応答にも同じ番号を付ける。"""

    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return

        number = uuid4().hex[:12]
        request_id.set(number)
        started = perf_counter()
        status = 500  # 応答を始める前に失敗したときは、このまま残る

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                MutableHeaders(scope=message)[REQUEST_ID_HEADER] = number
            await send(message)

        try:
            await self._app(scope, receive, send_with_id)
        finally:
            if scope["path"] not in _QUIET_PATHS or status >= 400:
                elapsed = (perf_counter() - started) * 1000
                path = quote(scope["path"])  # 改行を含む URL で、偽の行を作られないようにする
                logger.info("%s %s %d %.0f ms", scope["method"], path, status, elapsed)
