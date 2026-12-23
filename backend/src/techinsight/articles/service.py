"""記事を 1 件ずつ読み書きする。"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from techinsight.articles.models import Article, Category
from techinsight.articles.schemas import ArticleInput, ArticleUpdate
from techinsight.problems import FieldError, Problem, ProblemError, invalid_input


class ArticleNotFoundError(ProblemError):
    def __init__(self) -> None:
        super().__init__(
            Problem(
                type="/problems/article-not-found",
                title="記事が見つかりません",
                status=404,
                detail="削除されたか、URL が間違っています。",
            )
        )


class ArticleConflictError(ProblemError):
    def __init__(self) -> None:
        super().__init__(
            Problem(
                type="/problems/article-conflict",
                title="ほかの人が先に更新しています",
                status=409,
                detail="まだ保存していません。最新の内容を読み込んで、確かめてください。",
            )
        )


def get_article(session: Session, article_id: int) -> Article:
    article = session.get(Article, article_id)
    if article is None:
        raise ArticleNotFoundError
    return article


def create_article(session: Session, given: ArticleInput) -> Article:
    article = Article()
    _fill(session, article, given)
    session.add(article)
    session.commit()
    return article


def update_article(session: Session, article_id: int, given: ArticleUpdate) -> Article:
    article = _lock_article(session, article_id, given.version)
    _fill(session, article, given)
    session.commit()
    return article


def delete_article(session: Session, article_id: int, version: int) -> None:
    session.delete(_lock_article(session, article_id, version))
    session.commit()


def _lock_article(session: Session, article_id: int, version: int) -> Article:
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
