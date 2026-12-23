"""記事を読み出す問い合わせ。"""

from datetime import datetime

from sqlalchemy import ColumnElement, Select, UnaryExpression, func, select
from sqlalchemy.orm import Session

from techinsight.articles.fields import JST
from techinsight.articles.models import Article, Category
from techinsight.articles.schemas import (
    ArticleFilter,
    ArticleListQuery,
    ArticlePage,
    ArticleSummary,
)

EXCERPT_LENGTH = 200


def list_articles(session: Session, query: ArticleListQuery) -> ArticlePage:
    # 先に 1 ページ分の id を決め、その記事だけ本文を読む。
    # id は索引だけで決まるので、飛ばす記事を表から読まずに済む（例外は docs/database.md）
    page = select_page_ids(query).subquery()
    rows = session.execute(
        select(
            Article.id,
            Article.title,
            func.replace(func.left(Article.body_text, EXCERPT_LENGTH), "\n", " ").label("excerpt"),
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


def _conditions(selected: ArticleFilter) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if selected.category is not None:
        category_id = select(Category.id).where(Category.name == selected.category)
        conditions.append(Article.category_id == category_id.scalar_subquery())
    if selected.author is not None:
        conditions.append(Article.author == selected.author)
    if selected.year is not None:
        conditions.append(Article.published_at >= datetime(selected.year, 1, 1, tzinfo=JST))
        conditions.append(Article.published_at < datetime(selected.year + 1, 1, 1, tzinfo=JST))
    return conditions


def _order(query: ArticleListQuery) -> tuple[UnaryExpression[datetime], UnaryExpression[int]]:
    if query.sort == "oldest":
        return Article.published_at.asc(), Article.id.asc()
    return Article.published_at.desc(), Article.id.desc()
