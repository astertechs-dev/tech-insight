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
        Field(description="本文のうち、最初に一致した箇所の前後。省いた側には「…」が付く"),
    ]


class Hit(BaseModel):
    article: ArticleSummary
    same_content: Annotated[
        int, Field(description="題名も本文も同じ、ほかの記事の件数。絞り込みに関係なく数える")
    ]


class KeywordHit(Hit):
    highlight: Highlight


class KeywordResults(BaseModel):
    """見つかった記事。題名も本文も同じ記事は、いちばん新しい 1 件にまとめる。"""

    items: list[KeywordHit]
    total: Annotated[int, Field(description="まとめた後の、全部の件数")]
    page: int
    per_page: int
    facets: Annotated[ArticleFacets, Field(description="件数は、どれも `total` と同じ数え方")]


Pending = Annotated[
    int, Field(description="計算が済んでおらず、まだ見つけられない記事の件数（まとめた後の数）")
]


class SemanticQuery(ArticleFilter):
    q: Annotated[SearchText, Field(description="知りたいこと。日本語でも英語でもよい")]
    page: Page = 1
    per_page: PerPage = 20


class SemanticHit(Hit):
    similarity: Annotated[
        float, Field(description="質問や、元にした記事との近さ。1 に近いほど、内容が近い")
    ]


class Near(BaseModel):
    """質問に近いと言える記事。並び順の先頭から `count` 件が、これに当たる。"""

    count: int
    threshold: Annotated[
        float | None,
        Field(
            description="近さがこの値以上なら、近いとみなした。質問ごとに変わる。"
            "絞り込まなくても近い記事がなければ `null`"
        ),
    ]
    strong: Annotated[
        bool,
        Field(
            description="近い記事があると言い切れるか。`false` なら、`count` 件の中にも、"
            "質問に合う記事はないかもしれない。絞り込んでも変わらない"
        ),
    ]


class CategoryCounts(BaseModel):
    name: str
    counts: Annotated[list[int], Field(description="近さの区間ごとの件数。遠いほうから順")]


class Distribution(BaseModel):
    """絞り込みに合う記事の、近さの分布。近さを `step` の幅の区間に分けて、件数を数える。"""

    start: Annotated[
        float, Field(description="最初の区間の始まり。絞り込んでも、始まりと区間の数は変わらない")
    ]
    step: float
    categories: Annotated[list[CategoryCounts], Field(description="名前の順")]


class SemanticResults(BaseModel):
    """質問に近い順に並べた記事。題名も本文も同じ記事は、いちばん新しい 1 件にまとめる。"""

    items: list[SemanticHit]
    total: Annotated[int, Field(description="まとめた後の、全部の件数。近くない記事も含む")]
    page: int
    per_page: int
    near: Near
    distribution: Distribution
    facets: Annotated[
        ArticleFacets, Field(description="近い記事だけの件数。`near.count` と同じ数え方")
    ]
    pending: Pending


class RelatedArticles(BaseModel):
    similar: Annotated[
        list[SemanticHit],
        Field(
            description="内容の近い順に 5 件まで。題名も本文も同じ記事は、いちばん新しい 1 件に"
            "まとめる。計算の済んでいない記事は含まない"
        ),
    ]
    same_content: Annotated[
        list[ArticleSummary],
        Field(description="題名も本文も同じ、ほかの記事。新しい順に 20 件まで"),
    ]
    same_content_total: Annotated[
        int, Field(description="題名も本文も同じ、ほかの記事の全部の件数")
    ]
    pending: Pending
