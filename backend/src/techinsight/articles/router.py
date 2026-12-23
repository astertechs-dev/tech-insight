"""記事の API。"""

from typing import Annotated

from fastapi import APIRouter, Path, Query, Request, Response

from techinsight.articles import queries, service
from techinsight.articles.models import Article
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
from techinsight.database import SessionDep
from techinsight.problems import describe

router = APIRouter(
    prefix="/api/v1/articles",
    tags=["記事"],
    responses=describe({422: "入力に間違いがある", 503: "データベースが応答しない"}),
)

ArticleId = Annotated[int, Path(ge=1, lt=2**63, description="記事の番号")]

NOT_FOUND = describe({404: "記事がない"})
CONFLICT = describe({409: "ほかの人が先に更新している"})


@router.get("", summary="記事を一覧する")
def list_articles(session: SessionDep, query: Annotated[ArticleListQuery, Query()]) -> ArticlePage:
    return queries.list_articles(session, query)


@router.post("", summary="記事を投稿する", status_code=201)
def create_article(
    session: SessionDep, given: ArticleInput, request: Request, response: Response
) -> ArticleDetail:
    article = service.create_article(session, given)
    response.headers["Location"] = request.app.url_path_for("get_article", article_id=article.id)
    return _detail(article)


@router.get("/facets", summary="絞り込みの選択肢と、それぞれの件数を答える")
def count_facets(session: SessionDep, selected: Annotated[ArticleFilter, Query()]) -> ArticleFacets:
    return queries.count_facets(session, selected)


@router.get("/{article_id}", summary="記事を 1 件取得する", responses=NOT_FOUND)
def get_article(session: SessionDep, article_id: ArticleId) -> ArticleDetail:
    return _detail(service.get_article(session, article_id))


@router.put("/{article_id}", summary="記事を書き換える", responses=NOT_FOUND | CONFLICT)
def update_article(
    session: SessionDep, article_id: ArticleId, given: ArticleUpdate
) -> ArticleDetail:
    return _detail(service.update_article(session, article_id, given))


@router.delete(
    "/{article_id}", summary="記事を削除する", status_code=204, responses=NOT_FOUND | CONFLICT
)
def delete_article(
    session: SessionDep, article_id: ArticleId, version: Annotated[Version, Query()]
) -> None:
    service.delete_article(session, article_id, version)


def _detail(article: Article) -> ArticleDetail:
    return ArticleDetail(
        id=article.id,
        title=article.title,
        content=article.content,
        author=article.author,
        category=article.category.name,
        published_at=article.published_at,
        created_at=article.created_at,
        updated_at=article.updated_at,
        version=article.version,
    )
