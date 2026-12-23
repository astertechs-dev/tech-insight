"""記事を、与えられたベクトルに近い順に並べる。"""

from collections.abc import Sequence
from typing import Any

from sqlalchemy import ColumnElement, Subquery, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from techinsight.articles.models import Article
from techinsight.articles.queries import SAME_CONTENT, SUMMARY
from techinsight.articles.schemas import ArticleSummary
from techinsight.embedding.embedder import Vector
from techinsight.embedding.models import ArticleVector
from techinsight.search.schemas import SemanticHit


def score(model: str, vector: Vector | Sequence[float]) -> Subquery:
    """記事の内容ごとに、`vector` との近さを計算する。"""
    similarity: ColumnElement[float] = 1 - ArticleVector.embedding.cosine_distance(vector)
    # 記事を消した後も、そのベクトルは次の見直しまで残っている
    article = select(Article).where(Article.content_key == ArticleVector.content_key)
    return (
        select(ArticleVector.content_key, similarity.label("similarity"))
        .where(ArticleVector.model == model, article.exists())
        .subquery()
    )


def select_newest(*conditions: ColumnElement[bool]) -> Subquery:
    """条件に合う記事を選び、題名も本文も同じものは、いちばん新しい 1 件にまとめる。"""
    return (
        select(Article.id, Article.content_key, Article.published_at, Article.category_id)
        .where(*conditions)
        .ext(distinct_on(Article.content_key))
        .order_by(Article.content_key, Article.published_at.desc(), Article.id.desc())
        .subquery()
    )


def list_nearest(
    session: Session, scored: Subquery, newest: Subquery, limit: int, offset: int = 0
) -> list[SemanticHit]:
    """`score` で計算した近さの順に、`select_newest` で選んだ記事を並べる。"""
    page = (
        select(newest.c.id, newest.c.published_at, scored.c.similarity)
        .join(scored, scored.c.content_key == newest.c.content_key)
        .order_by(*_order(scored.c.similarity, newest.c))
        .limit(limit)
        .offset(offset)
        .subquery()
    )
    rows = session.execute(
        select(*SUMMARY, page.c.similarity, SAME_CONTENT)
        .join(page, page.c.id == Article.id)
        .join(Article.category)
        .order_by(*_order(page.c.similarity, page.c))
    )
    return [
        SemanticHit(
            article=ArticleSummary.model_validate(row),
            same_content=row.same_content,
            similarity=row.similarity,
        )
        for row in rows
    ]


def _order(similarity: ColumnElement[float], article: Any) -> tuple[ColumnElement[Any], ...]:
    return similarity.desc(), article.published_at.desc(), article.id.desc()
