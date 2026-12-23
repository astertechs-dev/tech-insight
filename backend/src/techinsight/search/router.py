"""検索の API。"""

from typing import Annotated

from fastapi import APIRouter, Query

from techinsight.database import SessionDep
from techinsight.problems import describe
from techinsight.search import keyword
from techinsight.search.schemas import KeywordQuery, KeywordResults

router = APIRouter(
    prefix="/api/v1/search",
    tags=["検索"],
    responses=describe({422: "入力に間違いがある", 503: "データベースが応答しない"}),
)


@router.get("/keyword", summary="語を含む記事を探す")
def search_by_keyword(
    session: SessionDep, query: Annotated[KeywordQuery, Query()]
) -> KeywordResults:
    return keyword.search_by_keyword(session, query)
