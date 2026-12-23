"""記事のベクトルを保存する。"""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from techinsight.articles.models import Article
from techinsight.embedding.embedder import Embedder
from techinsight.embedding.models import ArticleVector


def store_vector(session: Session, embedder: Embedder, content_key: UUID) -> None:
    """確定してある記事の内容のベクトルを、まだなければ計算して保存する。

    長い記事の計算には 1 秒以上かかる。計算している間は、データベースの接続もロックも持たない。
    持ったままにすると、長い記事の投稿が重なっただけで、ほかの人の一覧まで開けなくなる。
    """
    stored = session.scalar(
        select(ArticleVector.model).where(ArticleVector.content_key == content_key)
    )
    content = session.execute(
        select(Article.title, Article.body_text).where(Article.content_key == content_key).limit(1)
    ).one_or_none()
    session.commit()
    if stored == embedder.name or content is None:  # None になるのは、先に記事が消されたとき
        return

    row = insert(ArticleVector).values(
        content_key=content_key,
        model=embedder.name,
        embedding=embedder.embed_document(content.title, content.body_text),
    )
    # 計算している間に、ほかの処理が同じ内容のベクトルを保存していることがある
    session.execute(
        row.on_conflict_do_update(
            index_elements=[ArticleVector.content_key],
            set_={"model": row.excluded.model, "embedding": row.excluded.embedding},
        )
    )
    session.commit()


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
