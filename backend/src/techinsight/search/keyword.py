"""語を含む記事を探す。"""

from collections.abc import Sequence
from typing import Any

from sqlalchemy import ColumnElement, Select, SQLColumnExpression, and_, func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session, aliased

from techinsight.articles.models import Article
from techinsight.articles.queries import SUMMARY, conditions, count_facets
from techinsight.articles.schemas import ArticleSummary
from techinsight.search.matching import excerpt, fold, mark
from techinsight.search.schemas import Highlight, KeywordHit, KeywordQuery, KeywordResults


def search_by_keyword(session: Session, query: KeywordQuery) -> KeywordResults:
    words = split_words(query.q)
    page = select_page(query).subquery()
    other = aliased(Article)
    same_content = (
        select(func.count())
        .where(other.content_key == Article.content_key, other.id != Article.id)
        .scalar_subquery()
    )
    rows = session.execute(
        select(*SUMMARY, Article.body_text, same_content.label("same_content"))
        .join(page, page.c.id == Article.id)
        .join(Article.category)
        .order_by(*_order(page.c))
    )
    found = _contains_all(Article.search_text, words)
    contents = Article.content_key.distinct()
    total = session.scalars(select(func.count(contents)).where(found, *conditions(query))).one()
    return KeywordResults(
        items=[
            KeywordHit(
                article=ArticleSummary.model_validate(row),
                highlight=Highlight(
                    title=mark(row.title, words), excerpt=excerpt(row.body_text, words)
                ),
                same_content=row.same_content,
            )
            for row in rows
        ],
        total=total,
        page=query.page,
        per_page=query.per_page,
        facets=count_facets(session, query, found, unit=contents),
    )


def split_words(q: str) -> list[str]:
    return list(dict.fromkeys(fold(q).split()))


def select_page(query: KeywordQuery) -> Select[Any]:
    """題名も本文も同じ記事を 1 件にまとめてから、1 ページ分を選ぶ。"""
    words = split_words(query.q)
    title = func.split_part(Article.search_text, "\n", 1)
    newest = (
        select(Article.id, Article.published_at, _contains_all(title, words).label("in_title"))
        .where(_contains_all(Article.search_text, words), *conditions(query))
        .ext(distinct_on(Article.content_key))
        .order_by(Article.content_key, Article.published_at.desc(), Article.id.desc())
        .subquery()
    )
    return (
        select(newest)
        .order_by(*_order(newest.c))
        .limit(query.per_page)
        .offset((query.page - 1) * query.per_page)
    )


def _contains_all(text: SQLColumnExpression[str], words: Sequence[str]) -> ColumnElement[bool]:
    return and_(*(text.contains(word, autoescape=True) for word in words))


def _order(columns: Any) -> tuple[ColumnElement[Any], ...]:
    """題名にすべての語がある記事を先に、その中では新しい順に並べる。"""
    return columns.in_title.desc(), columns.published_at.desc(), columns.id.desc()
