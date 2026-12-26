"""記事の API の入力と出力の形。"""

from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from techinsight.articles.fields import Author, CategoryName, Content, PublishedAt, Title

Page = Annotated[int, Field(ge=1, le=100_000, description="何ページ目か")]
PerPage = Annotated[int, Field(ge=1, le=100, description="1 ページの件数")]
Version = Annotated[
    int, Field(ge=1, description="読んだときの `version`。その後に更新されていれば 409 になる")
]


class ArticleInput(BaseModel):
    """投稿する内容。"""

    model_config = ConfigDict(extra="forbid")

    title: Title
    content: Annotated[Content, Field(description="Markdown で書いた本文")]
    author: Author
    category: Annotated[CategoryName, Field(description="登録されているカテゴリの名前")]
    published_at: Annotated[
        PublishedAt,
        Field(
            default_factory=lambda: datetime.now(UTC),
            description="省くと、投稿したときになる。タイムゾーンがなければ、日本時間とみなす",
        ),
    ]


class ArticleUpdate(ArticleInput):
    """書き換えた後の内容。変えない項目も、すべて送る。"""

    published_at: Annotated[
        PublishedAt, Field(description="タイムゾーンがなければ、日本時間とみなす")
    ]
    version: Version


class ArticleFilter(BaseModel):
    """絞り込み。指定したすべてに当てはまる記事を選ぶ。"""

    model_config = ConfigDict(extra="forbid")

    category: Annotated[CategoryName | None, Field(description="カテゴリの名前")] = None
    author: Annotated[Author | None, Field(description="著者の名前")] = None
    year: Annotated[
        int | None, Field(ge=1970, le=2099, description="公開した年。日本時間で数える")
    ] = None


class ArticleListQuery(ArticleFilter):
    sort: Annotated[
        Literal["newest", "oldest"], Field(description="公開日時の新しい順か、古い順か")
    ] = "newest"
    page: Page = 1
    per_page: PerPage = 20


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
    """記事の全体。"""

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
    """絞り込みの選択肢の 1 つ。"""

    name: str
    count: Annotated[int, Field(description="選んだときの件数")]


class ArticleFacets(BaseModel):
    categories: Annotated[list[Facet], Field(description="名前の順。0 件のカテゴリも含む")]
    authors: Annotated[list[Facet], Field(description="名前の順。選んでいる著者は 0 件でも含む")]
    years: Annotated[list[Facet], Field(description="古い順。選んでいる年は 0 件でも含む")]
