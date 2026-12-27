"""記事を 1 件ずつ読み書きする。"""

import logging
from datetime import timedelta
from typing import Any
from uuid import UUID, uuid5

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from techinsight.articles.models import Article, Category, DeletedArticle
from techinsight.articles.schemas import ArticleDetail, ArticleInput, ArticleUpdate
from techinsight.embedding.embedder import Embedder
from techinsight.embedding.store import store_vector
from techinsight.problems import FieldError, Problem, ProblemError, invalid_input

logger = logging.getLogger(__name__)

KEPT_FOR = timedelta(days=30)  # 消した記事を、元に戻せるように取っておく長さ


class ArticleNotFoundError(ProblemError):
    def __init__(self) -> None:
        super().__init__(
            Problem(
                type="/problems/article-not-found",
                title="記事が見つかりません",
                status=404,
                detail="削除されたか、URL が間違っています。一覧から探し直してください。",
            )
        )


class ArticleConflictError(ProblemError):
    def __init__(self) -> None:
        super().__init__(
            Problem(
                type="/problems/article-conflict",
                title="読み込んだ後に、この記事が更新されています",
                status=409,
                detail="今回の操作は反映していません。最新の内容を読み込んで、確かめてください。",
            )
        )


def get_article(session: Session, article_id: int) -> ArticleDetail:
    article = session.get(Article, article_id)
    if article is None:
        raise ArticleNotFoundError
    return _detail(article)


def create_article(
    session: Session, embedder: Embedder, given: ArticleInput, key: UUID | None = None
) -> ArticleDetail:
    """記事を作る。`key` も内容も同じ投稿は、送り直されたものとみなし、前に作った記事を返す。"""
    # 省かれた項目は、送り直すたびに値が変わることがあるので、比べない
    post_key = key and uuid5(key, given.model_dump_json(exclude_unset=True))
    article = Article(post_key=post_key)
    _fill(session, article, given)
    session.add(article)
    try:
        session.flush()  # 同じ投稿を書き込んでいる途中なら、それが終わるまで、ここで待つ
    except IntegrityError:
        session.rollback()
        if post_key is None:  # 送り直しではない。空の値で探すと、関係のない記事が見つかる
            raise
        posted = session.scalar(select(Article).where(Article.post_key == post_key))
        if posted is None:
            raise
        return _detail(posted)
    return _save(session, embedder, article)


def update_article(
    session: Session, embedder: Embedder, article_id: int, given: ArticleUpdate
) -> ArticleDetail:
    article = _lock(session, article_id, given.version)
    _fill(session, article, given)
    return _save(session, embedder, article)


def delete_article(session: Session, article_id: int, version: int) -> None:
    """記事を、元に戻せるように別の表へ移す。取っておく長さを過ぎた記事は、このときに片付ける。"""
    article = _lock(session, article_id, version)
    session.execute(delete(DeletedArticle).where(DeletedArticle.deleted_at < func.now() - KEPT_FOR))
    session.add(DeletedArticle(**_values(article)))
    session.delete(article)
    session.commit()


def restore_article(session: Session, embedder: Embedder, article_id: int) -> ArticleDetail:
    """消した記事を、同じ番号と版のまま戻す。もう戻っていれば、その記事を返す。"""
    # 同時に戻そうとした人がいれば、終わるまで待つ。終わると、この表からはなくなっている
    deleted = session.get(DeletedArticle, article_id, with_for_update=True)
    if deleted is None:
        return get_article(session, article_id)
    # `session.add` で加えると、版が 1 に戻ってしまう
    article = insert(Article).values(_values(deleted))
    unless_posted = article.on_conflict_do_nothing(index_elements=["post_key"])
    if session.scalar(unless_posted.returning(Article.id)) is None:
        # 消している間に同じ投稿が送り直されて、別の記事ができている。番号は、その記事に残す
        session.execute(article.values(post_key=None))
    session.delete(deleted)
    return _save(session, embedder, session.get_one(Article, article_id))


def _values(source: Article | DeletedArticle) -> dict[str, Any]:
    """`articles` と `deleted_articles` の、どちらにもある項目の値"""
    names = [
        column.key for column in DeletedArticle.__table__.columns if column.key != "deleted_at"
    ]
    return {name: getattr(source, name) for name in names}


def _lock(session: Session, article_id: int, version: int) -> Article:
    """ほかの書き込みを待たせてから、読んだときと同じ版かを確かめる。

    先に確かめると、確かめてから書き込むまでの間に、ほかの更新が割り込める。
    """
    article = session.get(Article, article_id, with_for_update=True)
    if article is None:
        raise ArticleNotFoundError
    if article.version != version:
        raise ArticleConflictError
    return article


def _fill(session: Session, article: Article, given: ArticleInput) -> None:
    category = session.scalar(select(Category).where(Category.name == given.category))
    if category is None:
        raise ProblemError(
            invalid_input(
                [FieldError(field="category", message="登録されているカテゴリから選んでください")]
            )
        )
    article.title = given.title
    article.content = given.content
    article.author = given.author
    article.category = category
    article.published_at = given.published_at


def _save(session: Session, embedder: Embedder, article: Article) -> ArticleDetail:
    """記事を確定し、意味で探すためのベクトルも用意してから、保存した内容を返す。

    確定した後に読み直すと、その直後にほかの人が保存した内容が混ざる。応答は、確定する前に作る。
    """
    session.flush()
    saved, content_key = _detail(article), article.content_key
    session.commit()
    try:
        store_vector(session, embedder, content_key)
    except Exception:  # 記事は保存できている。ベクトルは、裏側の計算に任せる
        logger.exception("記事 %d のベクトルを、その場で計算できなかった", saved.id)
    return saved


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
