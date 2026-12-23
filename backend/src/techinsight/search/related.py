"""ある記事と内容の近い、ほかの記事を探す。"""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from techinsight.articles.models import Article
from techinsight.articles.queries import SUMMARY
from techinsight.articles.schemas import ArticleSummary
from techinsight.articles.service import ArticleNotFoundError
from techinsight.embedding.embedder import Embedder
from techinsight.embedding.models import ArticleVector
from techinsight.embedding.store import find_missing
from techinsight.search.ranking import list_nearest, score, select_newest
from techinsight.search.schemas import RelatedArticles, SemanticHit

SIMILAR_LIMIT = 5
SAME_CONTENT_LIMIT = 20
# 近さがこれに届かない記事は、関係がないとみなす。値の決め方は docs/adr/0002 に書いた
SIMILAR_FLOOR = 0.67


def find_related(session: Session, embedder: Embedder, article_id: int) -> RelatedArticles:
    content_key = session.scalar(select(Article.content_key).where(Article.id == article_id))
    if content_key is None:
        raise ArticleNotFoundError
    # 先に数える。後で数えると、間に計算の済んだ記事が、結果にも件数にも出ないことがある
    pending = len(find_missing(session, embedder.name))
    same_content = (Article.content_key == content_key, Article.id != article_id)
    rows = session.execute(
        select(*SUMMARY)
        .join(Article.category)
        .where(*same_content)
        .order_by(Article.published_at.desc(), Article.id.desc())
        .limit(SAME_CONTENT_LIMIT)
    )
    return RelatedArticles(
        similar=_find_similar(session, embedder.name, content_key),
        same_content=[ArticleSummary.model_validate(row) for row in rows],
        same_content_total=session.scalars(
            select(func.count()).select_from(Article).where(*same_content)
        ).one(),
        pending=pending,
    )


def _find_similar(session: Session, model: str, content_key: UUID) -> list[SemanticHit]:
    vector = session.scalar(
        select(ArticleVector.embedding).where(
            ArticleVector.content_key == content_key, ArticleVector.model == model
        )
    )
    if vector is None:  # まだ計算が済んでいない
        return []
    others = select_newest(Article.content_key != content_key)
    nearest = list_nearest(session, score(model, vector), others, SIMILAR_LIMIT)
    return [hit for hit in nearest if hit.similarity >= SIMILAR_FLOOR]
