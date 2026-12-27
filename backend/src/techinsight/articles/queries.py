"""記事を読み出す問い合わせ。"""

from collections.abc import Iterable
from datetime import datetime
from typing import Any

from sqlalchemy import ColumnElement, Select, UnaryExpression, and_, func, select
from sqlalchemy.orm import Session, aliased

from techinsight.articles.fields import JST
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

# `ArticleSummary` を作るのに要る列。`Article.category` と結合して使う
SUMMARY = (
    Article.id,
    Article.title,
    func.replace(func.left(Article.body_text, EXCERPT_LENGTH), "\n", " ").label("excerpt"),
    Article.author,
    Category.name.label("category"),
    Article.published_at,
)

_other = aliased(Article)

# 題名も本文も同じ、ほかの記事の件数
SAME_CONTENT = (
    select(func.count())
    .where(_other.content_key == Article.content_key, _other.id != Article.id)
    .scalar_subquery()
    .label("same_content")
)


def list_articles(session: Session, query: ArticleListQuery) -> ArticlePage:
    # 先に 1 ページ分の id を決め、その記事だけ本文を読む。
    # id は索引だけで決まるので、飛ばす記事を表から読まずに済む（例外は docs/database.md）
    page = select_page_ids(query).subquery()
    rows = session.execute(
        select(*SUMMARY)
        .join(page, page.c.id == Article.id)
        .join(Article.category)
        .order_by(*_order(query))
    )
    total = session.scalars(
        select(func.count()).select_from(Article).where(*conditions(query))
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
        .where(*conditions(query))
        .order_by(*_order(query))
        .limit(query.per_page)
        .offset((query.page - 1) * query.per_page)
    )


def count_facets(
    session: Session,
    selected: ArticleFilter,
    *also: ColumnElement[bool],
    unit: ColumnElement[Any] = Article.id.expression,
) -> ArticleFacets:
    """選択肢ごとの件数を数える。検索では、`also` で条件を足し、`unit` で数えるものを変える。

    自分と同じ種類の絞り込みは数に入れない。「Backend」を選んでいても、
    「Frontend に切り替えたら何件か」が分かるようにするためである。
    """

    def without(kind: str) -> list[ColumnElement[bool]]:
        return [*also, *conditions(selected.model_copy(update={kind: None}))]

    count = func.count(unit)
    year = func.to_char(func.timezone(JST.utcoffset(None), Article.published_at), "YYYY")
    categories = session.execute(
        select(Category.name, count)
        .outerjoin(Article, and_(Article.category_id == Category.id, *without("category")))
        .group_by(Category.id)
    )
    authors = session.execute(
        select(Article.author, count).where(*without("author")).group_by(Article.author)
    )
    years = session.execute(select(year, count).where(*without("year")).group_by(year))
    return ArticleFacets(
        categories=_facets(categories.all(), selected.category),
        authors=_facets(authors.all(), selected.author),
        years=_facets(years.all(), selected.year),
    )


def _facets(counted: Iterable[tuple[str, int]], selected: str | int | None) -> list[Facet]:
    counts = dict(counted)
    if selected is not None:  # 0 件でも残す。消えると、何を選んでいるかを画面で示せない
        counts.setdefault(str(selected), 0)
    return [Facet(name=name, count=counts[name]) for name in sorted(counts)]


def conditions(selected: ArticleFilter) -> list[ColumnElement[bool]]:
    """絞り込みを、問い合わせの条件に直す。"""
    chosen: list[ColumnElement[bool]] = []
    if selected.category is not None:
        category_id = select(Category.id).where(Category.name == selected.category)
        chosen.append(Article.category_id == category_id.scalar_subquery())
    if selected.author is not None:
        chosen.append(Article.author == selected.author)
    if selected.year is not None:
        chosen.append(Article.published_at >= datetime(selected.year, 1, 1, tzinfo=JST))
        chosen.append(Article.published_at < datetime(selected.year + 1, 1, 1, tzinfo=JST))
    return chosen


def _order(query: ArticleListQuery) -> tuple[UnaryExpression[datetime], UnaryExpression[int]]:
    if query.sort == "oldest":
        return Article.published_at.asc(), Article.id.asc()
    return Article.published_at.desc(), Article.id.desc()
