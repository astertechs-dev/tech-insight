"""記事を読み出す問い合わせ。"""

from datetime import datetime

from sqlalchemy import ColumnElement, Select, UnaryExpression, and_, func, select
from sqlalchemy.orm import Session

from techinsight.articles.models import Article, Category
from techinsight.articles.schemas import (
    ArticleFacets,
    ArticleFilter,
    ArticleListQuery,
    ArticlePage,
    ArticleSummary,
    Facet,
)

EXCERPT_LENGTH = 200


def list_articles(session: Session, query: ArticleListQuery) -> ArticlePage:
    # 先に索引だけで 1 ページ分の id を決め、その記事だけ本文を読む。
    # 後ろのページを開いても、飛ばす記事の本文は読まない
    page = select_page_ids(query).subquery()
    rows = session.execute(
        select(
            Article.id,
            Article.title,
            func.left(func.replace(Article.body_text, "\n", " "), EXCERPT_LENGTH).label("excerpt"),
            Article.author,
            Category.name.label("category"),
            Article.published_at,
        )
        .join(page, page.c.id == Article.id)
        .join(Article.category)
        .order_by(*_order(query))
    )
    total = session.scalars(
        select(func.count()).select_from(Article).where(*_conditions(query))
    ).one()
    return ArticlePage(
        items=[ArticleSummary.model_validate(row) for row in rows],
        total=total,
        page=query.page,
        per_page=query.per_page,
    )


def select_page_ids(query: ArticleListQuery) -> Select[int]:
    return (
        select(Article.id)
        .where(*_conditions(query))
        .order_by(*_order(query))
        .limit(query.per_page)
        .offset((query.page - 1) * query.per_page)
    )


def count_facets(session: Session, selected: ArticleFilter) -> ArticleFacets:
    """選択肢ごとの件数を数える。

    自分と同じ種類の絞り込みは数に入れない。「Backend」を選んでいても、
    「Frontend に切り替えたら何件か」が分かるようにするためである。
    """
    categories = session.execute(
        select(Category.name, func.count(Article.id).label("count"))
        .outerjoin(
            Article,
            and_(
                Article.category_id == Category.id,
                *_conditions(selected.model_copy(update={"category": None})),
            ),
        )
        .group_by(Category.id)
        .order_by(Category.name)
    )
    authors = session.execute(
        select(Article.author.label("name"), func.count().label("count"))
        .where(*_conditions(selected.model_copy(update={"author": None})))
        .group_by(Article.author)
        .order_by(Article.author)
    )
    return ArticleFacets(
        categories=[Facet.model_validate(row) for row in categories],
        authors=[Facet.model_validate(row) for row in authors],
    )


def _conditions(selected: ArticleFilter) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if selected.category is not None:
        category_id = select(Category.id).where(Category.name == selected.category)
        conditions.append(Article.category_id == category_id.scalar_subquery())
    if selected.author is not None:
        conditions.append(Article.author == selected.author)
    return conditions


def _order(query: ArticleListQuery) -> tuple[UnaryExpression[datetime], UnaryExpression[int]]:
    if query.sort == "oldest":
        return Article.published_at.asc(), Article.id.asc()
    return Article.published_at.desc(), Article.id.desc()
