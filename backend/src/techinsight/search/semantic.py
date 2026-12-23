"""質問に内容の近い記事を探す。

どんな質問にも「いちばん近い記事」はあるので、近いと言えるかどうかは別に判断する。
"""

from collections.abc import Iterable, Sequence
from typing import Any
from unicodedata import normalize

from sqlalchemy import ARRAY, ColumnElement, Integer, Subquery, Uuid, any_, func, literal, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

from techinsight.articles.models import Article, Category
from techinsight.articles.queries import SAME_CONTENT, SUMMARY, conditions, count_facets
from techinsight.articles.schemas import ArticleSummary
from techinsight.embedding.embedder import Embedder, Vector
from techinsight.embedding.models import ArticleVector
from techinsight.embedding.store import find_missing
from techinsight.search.schemas import (
    CategoryCounts,
    Distribution,
    Near,
    SemanticHit,
    SemanticQuery,
    SemanticResults,
)

# 近さを、この幅の段に分けて数える
STEP = 0.005
# 近いと判断する境目。値の決め方は docs/adr/0002 に書いた。モデルを変えたら、測り直して決める
NEAR_FLOOR = 76  # いちばん近い記事がこの段（0.38）に届かなければ、近い記事はないとする
NEAR_STEPS = 10  # 基準の記事から、広くてもこの段数（0.05）だけ下までを近いとする
NEAR_SHARE = 5  # どの記事とも近さが似ている質問では、最も遠い記事との差の 5 分の 1 までに狭める
SHORT_BYTES = 200  # 本文がこれより短い記事は、ほかに近い記事があれば、基準にしない

type Count = tuple[int, bool, str | None, int]  # 近さの段、本文が短いか、カテゴリ、件数


def search_by_meaning(
    session: Session, embedder: Embedder, query: SemanticQuery
) -> SemanticResults:
    # 全角の英数字や半角カナで尋ねても、同じ結果になるようにする
    question = embedder.embed_query(normalize("NFKC", query.q))
    scored, newest = _score(embedder.name, question), _newest(query)
    counts = _count(session, scored, newest)

    # 境目は、絞り込む前のすべての記事で決める。絞り込みで、同じ記事の扱いが変わらないようにする
    steps = [step for step, *_ in counts] or [0]
    lowest, highest = min(steps), max(steps)
    near_from = _near_from(lowest, highest, [step for step, short, *_ in counts if not short])
    near_keys = session.scalars(
        select(scored.c.content_key).where(scored.c.step >= near_from)
    ).all()
    return SemanticResults(
        items=_page(session, query, scored, newest),
        total=sum(count for *_, count in counts),
        page=query.page,
        per_page=query.per_page,
        near=Near(
            count=sum(count for step, *_, count in counts if step >= near_from),
            threshold=_similarity(near_from) if near_from <= highest else None,
        ),
        distribution=_distribution(counts, lowest, highest),
        facets=count_facets(
            session,
            query,
            Article.content_key == any_(literal(near_keys, ARRAY(Uuid))),
            unit=Article.content_key.distinct(),
        ),
        pending=len(find_missing(session, embedder.name)),
    )


def _score(model: str, question: Vector) -> Subquery:
    """記事の内容ごとに、質問との近さを計算する。"""
    similarity: ColumnElement[float] = 1 - ArticleVector.embedding.cosine_distance(question)
    article = select(Article).where(Article.content_key == ArticleVector.content_key)
    return (
        select(
            ArticleVector.content_key,
            similarity.label("similarity"),
            func.floor(similarity / STEP).cast(Integer).label("step"),
            article.where(func.octet_length(Article.content) < SHORT_BYTES).exists().label("short"),
        )
        .where(ArticleVector.model == model, article.exists())
        .subquery()
    )


def _newest(query: SemanticQuery) -> Subquery:
    """絞り込みに合う記事を選び、題名も本文も同じものは、いちばん新しい 1 件にまとめる。"""
    return (
        select(Article.id, Article.content_key, Article.published_at, Article.category_id)
        .where(*conditions(query))
        .ext(distinct_on(Article.content_key))
        .order_by(Article.content_key, Article.published_at.desc(), Article.id.desc())
        .subquery()
    )


def _count(session: Session, scored: Subquery, newest: Subquery) -> Sequence[Count]:
    """段などの組ごとに数える。絞り込みに合わない記事は、カテゴリを None、件数を 0 とする。"""
    return session.execute(
        select(scored.c.step, scored.c.short, Category.name, func.count(newest.c.id))
        .outerjoin(newest, newest.c.content_key == scored.c.content_key)
        .outerjoin(Category, Category.id == newest.c.category_id)
        .group_by(scored.c.step, scored.c.short, Category.name)
    ).all()


def _near_from(lowest: int, highest: int, long: Iterable[int]) -> int:
    """近いとみなす、いちばん下の段を決める。近い記事がなければ、どの記事よりも上の段にする。"""
    if highest < NEAR_FLOOR:
        return highest + 1
    # 短い記事は、題名の語が質問と重なるだけで、詳しい記事よりずっと近くなる
    reference = max((step for step in long if step >= NEAR_FLOOR), default=highest)
    return reference - min(NEAR_STEPS, (reference - lowest) // NEAR_SHARE)


def _distribution(counts: Sequence[Count], lowest: int, highest: int) -> Distribution:
    by_category: dict[str, list[int]] = {}
    for step, _, category, count in counts:
        if category is not None:
            by_step = by_category.setdefault(category, [0] * (highest - lowest + 1))
            by_step[step - lowest] += count
    return Distribution(
        start=_similarity(lowest),
        step=STEP,
        categories=[
            CategoryCounts(name=name, counts=by_category[name]) for name in sorted(by_category)
        ],
    )


def _similarity(step: int) -> float:
    return round(step * STEP, 3)


def _page(
    session: Session, query: SemanticQuery, scored: Subquery, newest: Subquery
) -> list[SemanticHit]:
    page = (
        select(newest.c.id, newest.c.published_at, scored.c.similarity)
        .join(scored, scored.c.content_key == newest.c.content_key)
        .order_by(*_order(scored.c.similarity, newest.c))
        .limit(query.per_page)
        .offset((query.page - 1) * query.per_page)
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
