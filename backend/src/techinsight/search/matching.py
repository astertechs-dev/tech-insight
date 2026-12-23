"""探した語が、元の文章のどこにあるかを調べる。"""

import re
import unicodedata
from collections.abc import Iterator, Sequence
from functools import lru_cache

from techinsight.search.schemas import TextPart

EXCERPT_LENGTH = 120
LEAD_LENGTH = 40  # 一致した箇所より前に見せる長さ
BREAK_LENGTH = 20  # 単語の切れ目を探す範囲
ELLIPSIS = TextPart(text="…", matched=False)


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
    """最初に一致した箇所の前後を切り出し、省いた側に「…」を付ける。

    一致しなければ、始めから切り出す。最初に一致した箇所は、長くても途中で切らない。
    """
    lines = text.rstrip().split("\n")
    # 語は改行を含まないので、行をまたいで一致しない
    matches = ((number, _find(line, words)) for number, line in enumerate(lines))
    first, (match_start, match_end) = next(
        ((number, found[0]) for number, found in matches if found), (0, (0, 0))
    )
    rest = " ".join(lines[first:])
    start = _word_start(rest, match_start - LEAD_LENGTH)
    end = max(match_end, _word_end(rest, start + EXCERPT_LENGTH))

    parts = mark(rest[start:end], words)
    if first or start:
        parts.insert(0, ELLIPSIS)
    if end < len(rest):
        parts.append(ELLIPSIS)
    return parts


def _word_start(text: str, position: int) -> int:
    """英文を単語の途中から始めないように、すぐ近くに空白があれば、その次まで進む。"""
    if position <= 0:
        return 0
    return text.find(" ", position, position + BREAK_LENGTH) + 1 or position


def _word_end(text: str, position: int) -> int:
    """英文を単語の途中で終えないように、すぐ近くに空白があれば、その手前まで戻る。"""
    if position >= len(text):
        return len(text)
    space = text.rfind(" ", position - BREAK_LENGTH, position + 1)
    return position if space < 0 else space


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
