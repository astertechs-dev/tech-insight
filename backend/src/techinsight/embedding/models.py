"""ベクトルの表。"""

from uuid import UUID

from pgvector.sqlalchemy import HALFVEC
from sqlalchemy import Text
from sqlalchemy.orm import Mapped, mapped_column

from techinsight.database import Base

DIMENSIONS = 384


class ArticleVector(Base):
    """記事の内容 1 種類につき 1 行。題名も本文も同じ記事は、同じ行を使う。"""

    __tablename__ = "article_vectors"

    content_key: Mapped[UUID] = mapped_column(
        primary_key=True, comment="articles.content_key と同じ値"
    )
    model: Mapped[str] = mapped_column(Text, comment="ベクトルの作り方の名前")
    embedding: Mapped[list[float]] = mapped_column(HALFVEC(DIMENSIONS))
