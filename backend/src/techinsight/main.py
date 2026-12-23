"""API の組み立て。"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from importlib.metadata import version

from fastapi import FastAPI
from sqlalchemy.orm import sessionmaker

from techinsight import health, problems
from techinsight.config import Settings
from techinsight.database import build_engine, build_probe
from techinsight.logs import RequestLog


def create_app(settings: Settings | None = None) -> FastAPI:
    """設定から API を組み立てる。テストでは、設定を差し替えて使う。"""
    settings = settings or Settings()
    url = str(settings.database_url)
    engine = build_engine(url)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        engine.dispose()

    app = FastAPI(title="TechInsight API", version=version("techinsight"), lifespan=lifespan)
    app.state.sessions = sessionmaker(engine)
    app.state.probe = build_probe(url)
    app.add_middleware(RequestLog)
    problems.install(app)
    app.include_router(health.router)
    return app
