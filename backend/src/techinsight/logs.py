"""ログの形と、要求 1 件ごとの記録。"""

import logging
from contextvars import ContextVar
from time import perf_counter
from uuid import uuid4

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)

REQUEST_ID_HEADER = "X-Request-ID"
# 数秒おきに呼ばれるので、残すと大事な記録が埋もれる
_QUIET_PATHS = {"/healthz", "/readyz"}

request_id: ContextVar[str] = ContextVar("request_id", default="-")


def configure() -> None:
    """どのログにも要求の番号を付け、1 件の要求の記録をたどれるようにする。"""

    def add_request_id(record: logging.LogRecord) -> bool:
        record.request_id = request_id.get()
        return True

    handler = logging.StreamHandler()
    handler.addFilter(add_request_id)
    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s")
    )
    logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)
    for name in ("uvicorn", "uvicorn.error"):
        server = logging.getLogger(name)
        server.handlers.clear()
        server.propagate = True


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
                logger.info("%s %s %d %.0f ms", scope["method"], scope["path"], status, elapsed)
