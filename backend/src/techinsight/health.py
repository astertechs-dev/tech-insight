"""稼働状況を答える API。"""

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from techinsight.database import SessionDep
from techinsight.problems import Problem

router = APIRouter(tags=["稼働状況"])


class Health(BaseModel):
    status: Literal["ok"] = "ok"


@router.get("/healthz", summary="API が動いているかを答える")
def live() -> Health:
    """データベースには触れない。止まっているのがどちらなのかを切り分けるためである。"""
    return Health()


@router.get(
    "/readyz",
    summary="データベースを使える状態かを答える",
    responses={503: {"model": Problem, "description": "データベースが応答しない"}},
)
def ready(session: SessionDep) -> Health:
    session.execute(select(1))
    return Health()
