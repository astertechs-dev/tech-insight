"""記事の CSV を読み、すべての行が決まりに合っているかを確かめる。"""

import csv
from collections.abc import Iterator
from pathlib import Path
from typing import Annotated, TextIO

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
        try:
            return _validate(_number_rows(file))
        except UnicodeDecodeError as error:
            raise InvalidCsvError(["文字コードが UTF-8 ではない"]) from error


def _number_rows(file: TextIO) -> Iterator[tuple[int, list[str]]]:
    """1 件ずつ、始まりの行番号を付けて返す。空行は飛ばすが、番号には数える。"""
    reader = csv.reader(file, strict=True)
    line = 1
    try:
        for values in reader:
            if values:
                yield line, values
            line = reader.line_num + 1  # 1 件が複数の行にわたることもある
    except csv.Error as error:
        raise InvalidCsvError([f"{line} 行目: CSV として読めない（{error}）"]) from error


def _validate(rows: Iterator[tuple[int, list[str]]]) -> list[CsvArticle]:
    line, header = next(rows, (1, []))
    absent = CsvArticle.model_fields.keys() - set(header)
    if absent:
        raise InvalidCsvError([f"{line} 行目: 見出しに {'、'.join(sorted(absent))} がない"])

    articles: list[CsvArticle] = []
    reasons: list[str] = []
    seen: dict[int, int] = {}
    try:
        for line, values in rows:
            if len(values) != len(header):
                reasons.append(f"{line} 行目: 列の数が見出しと合わない")
                continue
            try:
                article = CsvArticle.model_validate(dict(zip(header, values, strict=True)))
            except ValidationError as error:
                reasons += [f"{line} 行目の {e['loc'][0]}: {explain(e)}" for e in error.errors()]
                continue
            if article.id in seen:
                reasons.append(f"{line} 行目の id: {seen[article.id]} 行目と同じ番号である")
            seen.setdefault(article.id, line)
            articles.append(article)
    except InvalidCsvError as broken:  # この先は読めないので、ここまでの分と合わせて知らせる
        reasons += broken.reasons
    if reasons:
        raise InvalidCsvError(reasons)
    return articles
