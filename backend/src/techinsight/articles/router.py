"""記事の API。"""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, Path, Query, Request, Response

from techinsight.articles import queries, service
from techinsight.articles.schemas import (
    ArticleDetail,
    ArticleFacets,
    ArticleFilter,
    ArticleInput,
    ArticleListQuery,
    ArticlePage,
    ArticleUpdate,
    Version,
)
from techinsight.database import SessionDep, SnapshotDep
from techinsight.embedding.embedder import EmbedderDep
from techinsight.problems import describe

router = APIRouter(
    prefix="/api/v1/articles",
    tags=["記事"],
    responses=describe({422: "入力に間違いがある", 503: "データベースが応答しない"}),
)

ArticleId = Annotated[int, Path(ge=1, lt=2**63, description="記事の番号")]
PostKey = Annotated[
    UUID | None,
    Header(
        alias="Idempotency-Key",
        description="投稿ごとに作る UUID。同じ番号と内容で送り直しても、記事は増えない",
    ),
]

NOT_FOUND = describe({404: "記事がない"})
CONFLICT = describe({409: "読んだ後に、記事が更新されている"})


@router.get("", summary="記事を一覧する")
def list_articles(session: SnapshotDep, query: Annotated[ArticleListQuery, Query()]) -> ArticlePage:
    return queries.list_articles(session, query)


@router.post("", summary="記事を投稿する", status_code=201)
def create_article(
    session: SessionDep,
    embedder: EmbedderDep,
    given: ArticleInput,
    request: Request,
    response: Response,
    key: PostKey = None,
) -> ArticleDetail:
    article = service.create_article(session, embedder, given, key)
    response.headers["Location"] = request.app.url_path_for("get_article", article_id=article.id)
    return article


# /{article_id} より前に置く。後に置くと、facets が記事の番号として読まれる
@router.get("/facets", summary="絞り込みの選択肢と、それぞれの件数を答える")
def count_facets(
    session: SnapshotDep, selected: Annotated[ArticleFilter, Query()]
) -> ArticleFacets:
    return queries.count_facets(session, selected)


@router.get("/{article_id}", summary="記事を 1 件取得する", responses=NOT_FOUND)
def get_article(session: SnapshotDep, article_id: ArticleId) -> ArticleDetail:
    return service.get_article(session, article_id)


@router.put("/{article_id}", summary="記事を書き換える", responses=NOT_FOUND | CONFLICT)
def update_article(
    session: SessionDep, embedder: EmbedderDep, article_id: ArticleId, given: ArticleUpdate
) -> ArticleDetail:
    return service.update_article(session, embedder, article_id, given)


@router.delete(
    "/{article_id}", summary="記事を削除する", status_code=204, responses=NOT_FOUND | CONFLICT
)
def delete_article(
    session: SessionDep, article_id: ArticleId, version: Annotated[Version, Query()]
) -> None:
    service.delete_article(session, article_id, version)


# 何度送っても、結果は同じになる。本文のない POST にすると、ほかのサイトのページからも送れてしまう
@router.put("/{article_id}/restore", summary="消した記事を元に戻す", responses=NOT_FOUND)
def restore_article(
    session: SessionDep, embedder: EmbedderDep, article_id: ArticleId
) -> ArticleDetail:
    return service.restore_article(session, embedder, article_id)
