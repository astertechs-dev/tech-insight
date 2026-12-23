"""記事が 1 万件に増えても、一覧の並べ替えに索引が使われることを確かめる。"""

from typing import Any

import pytest
from sqlalchemy import Select, text
from sqlalchemy.orm import Session

from techinsight.articles.queries import select_page_ids
from techinsight.articles.schemas import ArticleListQuery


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
        table = node.get("Relation Name")
        nodes.append(f"{node['Node Type']} on {table}" if table else node["Node Type"])
        waiting += node.get("Plans", [])
    return nodes


@pytest.mark.usefixtures("ten_thousand_articles")
@pytest.mark.parametrize("sort", ["newest", "oldest"])
@pytest.mark.parametrize(
    "selected",
    [
        pytest.param({}, id="すべて"),
        pytest.param({"category": "カテゴリ 2"}, id="カテゴリ"),
        pytest.param({"author": "著者 3"}, id="著者"),
        pytest.param({"year": 2023}, id="年"),
        pytest.param({"category": "カテゴリ 2", "author": "著者 1", "year": 2023}, id="全部"),
    ],
)
def test_listing_reads_only_the_index(
    session: Session, selected: dict[str, str | int], sort: str
) -> None:
    query = ArticleListQuery.model_validate(selected | {"sort": sort})

    nodes = plan_nodes(session, select_page_ids(query))

    scans = {node for node in nodes if node.endswith(" on articles")}
    assert scans, nodes
    assert all(scan.startswith("Index") for scan in scans), nodes
    assert not {"Sort", "Incremental Sort"} & set(nodes), nodes
