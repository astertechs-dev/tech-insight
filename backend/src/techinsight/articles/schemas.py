"""記事の API の入力と出力の形。"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from techinsight.articles.fields import Author, CategoryName, Content, PublishedAt, Title

Version = Annotated[int, Field(ge=1, description="読んだときの `version`。違っていれば 409 を返す")]


class ArticleInput(BaseModel):
    """投稿する内容。"""

    model_config = ConfigDict(extra="forbid")

    title: Title
    content: Annotated[Content, Field(description="Markdown で書いた本文")]
    author: Author
    category: Annotated[CategoryName, Field(description="登録されているカテゴリの名前")]
    published_at: Annotated[
        PublishedAt, Field(description="タイムゾーンがなければ、日本時間とみなす")
    ]


class ArticleUpdate(ArticleInput):
    """書き換えた後の内容。変えない項目も、すべて送る。"""

    version: Version


class ArticleFilter(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: Annotated[str | None, Field(description="カテゴリの名前")] = None
    author: Annotated[str | None, Field(description="著者の名前")] = None


class ArticleListQuery(ArticleFilter):
    sort: Annotated[
        Literal["newest", "oldest"], Field(description="公開日時の新しい順か、古い順か")
    ] = "newest"
    page: Annotated[int, Field(ge=1, le=100_000)] = 1
    per_page: Annotated[int, Field(ge=1, le=100)] = 20


class ArticleSummary(BaseModel):
    """一覧に並べる 1 件。"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    excerpt: Annotated[str, Field(description="本文の始めの部分。Markdown の記号は除いてある")]
    author: str
    category: str
    published_at: datetime


class ArticlePage(BaseModel):
    items: list[ArticleSummary]
    total: Annotated[int, Field(description="条件に合う記事の、全部の件数")]
    page: int
    per_page: int


class ArticleDetail(BaseModel):
    """1 件の記事のすべて。"""

    id: int
    title: str
    content: Annotated[str, Field(description="Markdown で書いた本文")]
    author: str
    category: str
    published_at: datetime
    created_at: datetime
    updated_at: datetime
    version: Annotated[int, Field(description="書き換えるたびに 1 増える")]


class Facet(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    count: Annotated[int, Field(description="選んだときに一覧に出る件数")]


class ArticleFacets(BaseModel):
    """絞り込みの選択肢。"""

    categories: Annotated[list[Facet], Field(description="0 件のカテゴリも含む。名前の順")]
    authors: Annotated[list[Facet], Field(description="1 件以上の著者。名前の順")]
