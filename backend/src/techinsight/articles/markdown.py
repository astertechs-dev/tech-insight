"""Markdown の本文から、文章だけを取り出す。"""

from markdown_it import MarkdownIt
from markdown_it.token import Token

# 画面と同じく、表と打ち消し線も読み、HTML のタグはただの文字として扱う
_parser = MarkdownIt("commonmark", {"html": False}).enable(["table", "strikethrough"])


def to_plain_text(source: str) -> str:
    """見出しや強調などの記号を取り除き、段落ごとに 1 行にする。"""
    paragraphs = (_block_text(token) for token in _parser.parse(source))
    return "\n".join(paragraph for paragraph in paragraphs if paragraph)


def _block_text(token: Token) -> str:
    match token.type:
        case "inline":
            return _inline_text(token)
        case "fence" | "code_block":
            return token.content.rstrip("\n")
        case _:
            return ""


def _inline_text(token: Token) -> str:
    match token.type:
        case "inline" | "image":  # 画像は、代わりに読む文章にする
            return "".join(_inline_text(child) for child in token.children or ())
        case "text" | "code_inline":
            return token.content
        case "softbreak" | "hardbreak":
            return " "
        case _:
            return ""
