"""API の組み立て。"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, nullcontext
from importlib.metadata import version
from typing import Any

from fastapi import FastAPI
from sqlalchemy.orm import sessionmaker
from starlette.types import ASGIApp

from techinsight import health, problems
from techinsight.articles.router import router as articles
from techinsight.config import Settings
from techinsight.database import build_engine, build_probe
from techinsight.embedding.backfill import backfilling
from techinsight.embedding.embedder import Embedder, OnnxEmbedder
from techinsight.logs import RequestLog
from techinsight.search.router import router as search


class Api(FastAPI):
    def build_middleware_stack(self) -> ASGIApp:
        """記録を、いちばん外側に置く。予期しないエラーの応答にも、番号を付けるためである。"""
        return RequestLog(super().build_middleware_stack())

    def openapi(self) -> dict[str, Any]:
        if self.openapi_schema is None:
            problems.correct_media_types(super().openapi())
        return super().openapi()


def create_app(
    settings: Settings | None = None, embedder: Embedder | None = None, *, backfill: bool = True
) -> FastAPI:
    """設定から API を組み立てる。テストでは、設定とモデルを差し替え、裏側の計算を止めて使う。"""
    settings = settings or Settings()
    url = str(settings.database_url)
    engine = build_engine(url)
    sessions = sessionmaker(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.embedder = embedder or OnnxEmbedder(settings.model_path)
        with backfilling(sessions, app.state.embedder) if backfill else nullcontext():
            yield
        engine.dispose()

    app = Api(title="TechInsight API", version=version("techinsight"), lifespan=lifespan)
    app.state.sessions = sessions
    app.state.snapshots = sessionmaker(engine.execution_options(isolation_level="REPEATABLE READ"))
    app.state.probe = build_probe(url)
    problems.install(app)
    app.include_router(health.router)
    app.include_router(articles)
    app.include_router(search)
    return app
