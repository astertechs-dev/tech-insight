"""記事が 1 万件に増えても、一覧の並べ替えに索引が使われることを確かめる。"""

from typing import Any

import pytest
from sqlalchemy import ColumnElement, Select, select, text
from sqlalchemy.orm import Session

from techinsight.articles.models import Article


@pytest.fixture
def ten_thousand_articles(session: Session) -> None:
    session.execute(
        text("INSERT INTO categories (name) SELECT 'カテゴリ ' || n FROM generate_series(1, 4) n")
    )
    session.execute(
        text("""
            INSERT INTO articles (title, content, body_text, author, category_id, published_at)
            SELECT '記事 ' || n, repeat('body ', 60), repeat('body ', 60), '著者 ' || n % 8,
                   1 + n % 4, timestamptz '2023-01-01' + n * interval '1 hour'
            FROM generate_series(1, 10000) n
        """)
    )
    session.execute(text("ANALYZE articles"))


def plan_nodes(session: Session, statement: Select[Any]) -> list[str]:
    """PostgreSQL が選んだ手順を、外側から順に並べる。"""
    sql = statement.compile(session.get_bind(), compile_kwargs={"literal_binds": True})
    root = session.scalar(text(f"EXPLAIN (FORMAT JSON) {sql}"))[0]["Plan"]
    nodes, waiting = [], [root]
    while waiting:
        node = waiting.pop(0)
        nodes.append(node["Node Type"])
        waiting += node.get("Plans", [])
    return nodes


@pytest.mark.usefixtures("ten_thousand_articles")
@pytest.mark.parametrize("newest_first", [True, False])
@pytest.mark.parametrize(
    "conditions",
    [
        pytest.param([], id="すべて"),
        pytest.param([Article.category_id == 2], id="カテゴリ"),
        pytest.param([Article.author == "著者 3"], id="著者"),
        pytest.param([Article.category_id == 2, Article.author == "著者 1"], id="両方"),
    ],
)
def test_listing_reads_only_the_index(
    session: Session, conditions: list[ColumnElement[bool]], newest_first: bool
) -> None:
    order = [Article.published_at, Article.id]
    statement = (
        select(Article.id)
        .where(*conditions)
        .order_by(*(column.desc() if newest_first else column for column in order))
        .limit(20)
    )

    nodes = plan_nodes(session, statement)

    assert not {"Seq Scan", "Sort", "Incremental Sort"} & set(nodes), nodes
