"""記事の API。"""

from typing import Annotated

from fastapi import APIRouter, Query

from techinsight.articles import queries
from techinsight.articles.schemas import ArticleListQuery, ArticlePage
from techinsight.database import SessionDep
from techinsight.problems import describe

router = APIRouter(
    prefix="/api/v1/articles",
    tags=["記事"],
    responses=describe({422: "入力に間違いがある", 503: "データベースが応答しない"}),
)


@router.get("", summary="記事を一覧する")
def list_articles(session: SessionDep, query: Annotated[ArticleListQuery, Query()]) -> ArticlePage:
    return queries.list_articles(session, query)
