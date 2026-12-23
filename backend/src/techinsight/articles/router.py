"""記事の API。"""

from typing import Annotated

from fastapi import APIRouter, Query

from techinsight.articles import queries
from techinsight.articles.schemas import (
    ArticleFacets,
    ArticleFilter,
    ArticleListQuery,
    ArticlePage,
)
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


@router.get("/facets", summary="絞り込みの選択肢と、それぞれの件数を答える")
def count_facets(session: SessionDep, selected: Annotated[ArticleFilter, Query()]) -> ArticleFacets:
    return queries.count_facets(session, selected)
