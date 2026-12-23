"""記事のベクトルを保存する。"""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from techinsight.articles.models import Article
from techinsight.embedding.embedder import Embedder
from techinsight.embedding.models import ArticleVector


def store_vector(session: Session, embedder: Embedder, article: Article) -> None:
    """記事の内容のベクトルを、まだなければ計算して保存する。確定は、呼び出した側がする。"""
    stored = session.get(ArticleVector, article.content_key)
    if stored and stored.model == embedder.name:
        return
    row = insert(ArticleVector).values(
        content_key=article.content_key,
        model=embedder.name,
        embedding=embedder.embed_document(article.title, article.body_text),
    )
    # 計算している間に、ほかの処理が同じ内容のベクトルを保存していることがある
    session.execute(
        row.on_conflict_do_update(
            index_elements=[ArticleVector.content_key],
            set_={"model": row.excluded.model, "embedding": row.excluded.embedding},
        )
    )


def find_missing(session: Session, model: str) -> Sequence[UUID]:
    """この作り方のベクトルがまだない内容を、重ならないように並べる。"""
    ready = select(ArticleVector).where(
        ArticleVector.content_key == Article.content_key, ArticleVector.model == model
    )
    return session.scalars(select(Article.content_key).where(~ready.exists()).distinct()).all()


def delete_unused(session: Session) -> None:
    """どの記事にも使われなくなったベクトルを消す。"""
    used = select(Article).where(Article.content_key == ArticleVector.content_key)
    session.execute(delete(ArticleVector).where(~used.exists()))
