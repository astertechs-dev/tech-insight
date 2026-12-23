"""検索の API の入力と出力の形。"""

from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from techinsight.articles.fields import require_text
from techinsight.articles.schemas import (
    ArticleFacets,
    ArticleFilter,
    ArticleSummary,
    Page,
    PerPage,
)

SearchText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    AfterValidator(require_text),
]


class KeywordQuery(ArticleFilter):
    q: Annotated[
        SearchText, Field(description="探す語。空白で区切ると、すべての語を含む記事を探す")
    ]
    page: Page = 1
    per_page: PerPage = 20


class TextPart(BaseModel):
    text: str
    matched: Annotated[bool, Field(description="探した語に一致した部分か")]


class Highlight(BaseModel):
    """探した語に一致した部分と、それ以外の部分に区切った文章。"""

    title: Annotated[list[TextPart], Field(description="順につなげると、題名になる")]
    excerpt: Annotated[
        list[TextPart],
        Field(description="本文のうち、最初に一致した箇所の前後。前を省いたときは「…」で始まる"),
    ]


class KeywordHit(BaseModel):
    article: ArticleSummary
    highlight: Highlight
    same_content: Annotated[
        int, Field(description="題名も本文も同じ、ほかの記事の件数。絞り込みに関係なく数える")
    ]


class KeywordResults(BaseModel):
    """見つかった記事。題名も本文も同じ記事は、いちばん新しい 1 件にまとめる。"""

    items: list[KeywordHit]
    total: Annotated[int, Field(description="まとめた後の、全部の件数")]
    page: int
    per_page: int
    facets: Annotated[ArticleFacets, Field(description="件数は、どれも `total` と同じ数え方")]
