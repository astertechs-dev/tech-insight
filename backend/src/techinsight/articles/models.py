"""記事とカテゴリの表。"""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Computed,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from techinsight.articles.markdown import to_plain_text
from techinsight.database import Base


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(String(50), unique=True)


class Article(Base):
    __tablename__ = "articles"
    # 一覧は「絞り込んで、公開日時の順に 20 件」という使い方なので、1 つの索引で両方が済む形にする。
    # 公開日時が同じ記事の順番がページごとに変わらないように、id まで含める
    __table_args__ = (
        Index(None, "published_at", "id"),
        Index(None, "category_id", "published_at", "id"),
        Index(None, "author", "published_at", "id"),
        Index(None, "content_key"),
        Index(
            None,
            "search_text",
            postgresql_using="gin",
            postgresql_ops={"search_text": "gin_trgm_ops"},
            postgresql_with={"fastupdate": "off"},
        ),
    )

    # 消した記事を同じ番号で戻せるように、番号を指定した書き込みも受け付ける（always=False）
    id: Mapped[int] = mapped_column(BigInteger, Identity(always=False), primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text, comment="Markdown で書いた本文")
    body_text: Mapped[str] = mapped_column(
        Text, comment="content から記号を除いた文章。検索と抜粋に使う"
    )
    author: Mapped[str] = mapped_column(String(100))
    category_id: Mapped[int] = mapped_column(ForeignKey(Category.id))
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    version: Mapped[int] = mapped_column(
        server_default="1", comment="書き換えるたびに 1 増える。同時の更新に気づくために使う"
    )
    post_key: Mapped[UUID | None] = mapped_column(
        unique=True,
        comment="投稿に付いていた番号と、内容から作る。送り直された投稿に気づくために使う",
    )

    # 検索に使う 2 つの列。題名か本文が変わると、PostgreSQL が必ず一緒に作り直す
    content_key: Mapped[UUID] = mapped_column(
        Computed("md5(title || chr(10) || content)::uuid", persisted=True),
        comment="題名と本文が同じ記事で、同じ値になる",
    )
    search_text: Mapped[str] = mapped_column(
        Text,
        Computed("lower(normalize(title || chr(10) || body_text, NFKC))", persisted=True),
        deferred=True,  # 条件に使うだけなので、記事を読むたびに取り出さない
        comment="題名と本文から、全角と半角、大文字と小文字の違いをなくしたもの",
    )

    category: Mapped[Category] = relationship()

    __mapper_args__ = {"version_id_col": version}  # noqa: RUF012

    @validates("content")
    def _derive_body_text(self, _: str, content: str) -> str:
        """本文を変えたら、検索に使う文章も必ず作り直す。"""
        self.body_text = to_plain_text(content)
        return content


class DeletedArticle(Base):
    """消した記事 1 件。元に戻せるように、しばらく取っておく。

    消した日時のほかの項目は、消す直前の `articles` の値と同じである。
    """

    __tablename__ = "deleted_articles"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text)
    body_text: Mapped[str] = mapped_column(Text)
    author: Mapped[str] = mapped_column(String(100))
    category_id: Mapped[int] = mapped_column(ForeignKey(Category.id))
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    version: Mapped[int]
    post_key: Mapped[UUID | None]
    deleted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
