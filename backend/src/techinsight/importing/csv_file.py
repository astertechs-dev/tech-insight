"""記事の CSV を読み、すべての行が決まりに合っているかを確かめる。"""

import csv
from pathlib import Path
from typing import Annotated

from pydantic import BaseModel, Field, ValidationError

from techinsight.articles.fields import Author, CategoryName, Content, PublishedAt, Title
from techinsight.validation import explain


class CsvArticle(BaseModel):
    """CSV の 1 行。項目の名前は、見出しの名前と同じにする。"""

    id: Annotated[int, Field(gt=0, lt=2**63)]
    title: Title
    content: Content
    author: Author
    category: CategoryName
    published_at: PublishedAt


class InvalidCsvError(Exception):
    """正しくない行があった。直すべきところを、すべて `reasons` に並べる。"""

    def __init__(self, reasons: list[str]) -> None:
        super().__init__("\n".join(reasons))
        self.reasons = reasons


def read_articles(path: Path) -> list[CsvArticle]:
    # Excel で保存した CSV の先頭に付く、目に見えない印（BOM）も受け付ける
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file, strict=True)
        try:
            return _validate(reader)
        except csv.Error as error:
            line = reader.line_num + 1  # 最後まで読めた行の、次の行
            raise InvalidCsvError([f"{line} 行目: CSV として読めない（{error}）"]) from error
        except UnicodeDecodeError as error:
            raise InvalidCsvError(["文字コードが UTF-8 ではない"]) from error


def _validate(reader: csv.DictReader[str]) -> list[CsvArticle]:
    absent = CsvArticle.model_fields.keys() - set(reader.fieldnames or ())
    if absent:
        raise InvalidCsvError([f"1 行目: 見出しに {'、'.join(sorted(absent))} がない"])

    articles: list[CsvArticle] = []
    reasons: list[str] = []
    seen: dict[int, int] = {}
    line = reader.line_num + 1
    for row in reader:
        if None in row or None in row.values():
            reasons.append(f"{line} 行目: 列の数が見出しと合わない")
        else:
            try:
                article = CsvArticle.model_validate(row)
            except ValidationError as error:
                reasons += [f"{line} 行目の {e['loc'][0]}: {explain(e)}" for e in error.errors()]
            else:
                if article.id in seen:
                    reasons.append(f"{line} 行目の id: {seen[article.id]} 行目と同じ番号である")
                seen.setdefault(article.id, line)
                articles.append(article)
        # 1 件が複数の行にわたることがあるので、件数ではなく、読み終えた行から数える
        line = reader.line_num + 1
    if reasons:
        raise InvalidCsvError(reasons)
    return articles
