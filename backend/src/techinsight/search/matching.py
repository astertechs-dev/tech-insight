"""探した語が、元の文章のどこにあるかを調べる。"""

import re
import unicodedata
from collections.abc import Iterator, Sequence
from functools import lru_cache

from techinsight.search.schemas import TextPart

EXCERPT_LENGTH = 200
LEAD_LENGTH = 40  # 一致した箇所より前に見せる長さ


def fold(text: str) -> str:
    """全角と半角、大文字と小文字の違いをなくす。`articles.search_text` と同じ決まりにする。

    文章ごと小文字にすると、語の終わりの Σ が ς になる。PostgreSQL に合わせて、1 文字ずつ直す。
    """
    return "".join(map(str.lower, unicodedata.normalize("NFKC", text)))


def mark(text: str, words: Sequence[str]) -> list[TextPart]:
    """語に一致した部分と、それ以外の部分に分ける。`words` は `fold` を済ませておく。"""
    parts = []
    done = 0
    for start, end in _find(text, words):
        if done < start:
            parts.append(TextPart(text=text[done:start], matched=False))
        if done < end:
            parts.append(TextPart(text=text[max(done, start) : end], matched=True))
            done = end
    if done < len(text):
        parts.append(TextPart(text=text[done:], matched=False))
    return parts


def excerpt(text: str, words: Sequence[str]) -> list[TextPart]:
    """最初に一致した箇所の少し前から切り出す。一致しなければ、始めから切り出す。"""
    lines = text.split("\n")
    first, start = 0, 0
    for number, line in enumerate(lines):  # 語は改行を含まないので、行をまたいで一致しない
        if found := _find(line, words):
            first, start = number, _skip_partial_word(line, found[0][0] - LEAD_LENGTH)
            break
    parts = mark(" ".join(lines[first:])[start : start + EXCERPT_LENGTH], words)
    return [TextPart(text="…", matched=False), *parts] if first or start else parts


def _skip_partial_word(line: str, position: int) -> int:
    """英文を単語の途中から始めないように、すぐ近くに空白があれば、その次まで進む。"""
    if position <= 0:
        return 0
    return line.find(" ", position, position + LEAD_LENGTH // 2) + 1 or position


def _find(text: str, words: Sequence[str]) -> list[tuple[int, int]]:
    """一致したすべての箇所の、元の文章での始まりと終わり。"""
    longest_first = sorted(words, key=len, reverse=True)
    pattern = re.compile("|".join(map(re.escape, longest_first)))
    folded = fold(text)
    if not pattern.search(folded):
        return []
    if folded == text.lower() and len(folded) == len(text):  # 文字の位置が変わっていない
        return [match.span() for match in pattern.finditer(folded)]

    # 「㌔」が「キロ」になるように、文字の数が変わることがある。1 文字ずつ直して、元の位置を覚える
    folded, origins = "", []
    for start, end in _characters(text):
        piece = fold(text[start:end])
        folded += piece
        origins += [(start, end)] * len(piece)
    return [
        (origins[match.start()][0], origins[match.end() - 1][1])
        for match in pattern.finditer(folded)
    ]


def _characters(text: str) -> Iterator[tuple[int, int]]:
    """1 文字ずつの範囲。半角の「ｶﾞ」のように、次の濁点と合わせて 1 文字になるものはまとめる。"""
    start = 0
    for end in range(1, len(text) + 1):
        if end == len(text) or not _joins_previous(text[end]):
            yield start, end
            start = end


@lru_cache(maxsize=4096)
def _joins_previous(character: str) -> bool:
    return unicodedata.combining(unicodedata.normalize("NFKD", character)[0]) > 0
