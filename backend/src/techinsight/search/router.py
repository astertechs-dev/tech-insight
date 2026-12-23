"""検索の API。"""

from typing import Annotated

from fastapi import APIRouter, Query

from techinsight.articles.router import NOT_FOUND, ArticleId
from techinsight.database import SnapshotDep
from techinsight.embedding.embedder import EmbedderDep
from techinsight.problems import describe
from techinsight.search import keyword, related, semantic
from techinsight.search.schemas import (
    KeywordQuery,
    KeywordResults,
    RelatedArticles,
    SemanticQuery,
    SemanticResults,
)

router = APIRouter(
    prefix="/api/v1",
    tags=["検索"],
    responses=describe({422: "入力に間違いがある", 503: "データベースが応答しない"}),
)


@router.get("/search/keyword", summary="語を含む記事を探す")
def search_by_keyword(
    session: SnapshotDep, query: Annotated[KeywordQuery, Query()]
) -> KeywordResults:
    return keyword.search_by_keyword(session, query)


@router.get("/search/semantic", summary="質問に内容の近い記事を探す")
def search_by_meaning(
    session: SnapshotDep, embedder: EmbedderDep, query: Annotated[SemanticQuery, Query()]
) -> SemanticResults:
    return semantic.search_by_meaning(session, embedder, query)


@router.get(
    "/articles/{article_id}/related",
    summary="ある記事と内容の近い記事を取得する",
    responses=NOT_FOUND,
)
def find_related(
    session: SnapshotDep, embedder: EmbedderDep, article_id: ArticleId
) -> RelatedArticles:
    return related.find_related(session, embedder, article_id)
