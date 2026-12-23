"""記事を 1 件ずつ読み書きする。"""

from sqlalchemy.orm import Session

from techinsight.articles.models import Article
from techinsight.articles.schemas import ArticleDetail
from techinsight.problems import Problem, ProblemError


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


def get_article(session: Session, article_id: int) -> ArticleDetail:
    article = session.get(Article, article_id)
    if article is None:
        raise ArticleNotFoundError
    return _detail(article)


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
    )
