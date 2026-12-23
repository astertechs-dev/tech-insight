"""記事が 1 万件に増えても、1 ページ分を素早く選べることを、PostgreSQL の手順で確かめる。"""

import math
from typing import Any

import pytest
from sqlalchemy import Engine, Select, text
from sqlalchemy.orm import Session

from techinsight.articles.queries import list_articles, select_page_ids
from techinsight.articles.schemas import ArticleListQuery


@pytest.fixture
def ten_thousand_articles(engine: Engine, session: Session) -> None:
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
    session.commit()
    # 本番では自動で行われる片付け。済むまでは、索引だけで足りる場面でも表を読みにいく
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
        connection.execute(text("VACUUM ANALYZE articles"))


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


def first_and_last_page(session: Session, selected: dict[str, Any]) -> list[ArticleListQuery]:
    first = ArticleListQuery.model_validate(selected)
    total = list_articles(session, first).total
    assert total > first.per_page
    return [first, first.model_copy(update={"page": math.ceil(total / first.per_page)})]


@pytest.mark.usefixtures("ten_thousand_articles")
@pytest.mark.parametrize("sort", ["newest", "oldest"])
@pytest.mark.parametrize(
    "selected",
    [
        pytest.param({}, id="すべて"),
        pytest.param({"category": "カテゴリ 2"}, id="カテゴリ"),
        pytest.param({"author": "著者 3"}, id="著者"),
        pytest.param({"year": 2023}, id="年"),
        pytest.param({"category": "カテゴリ 2", "year": 2023}, id="カテゴリと年"),
        pytest.param({"author": "著者 3", "year": 2023}, id="著者と年"),
    ],
)
def test_page_is_selected_from_the_index_alone(
    session: Session, selected: dict[str, str | int], sort: str
) -> None:
    for query in first_and_last_page(session, selected | {"sort": sort}):
        nodes = plan_nodes(session, select_page_ids(query))

        scans = [node for node in nodes if node.endswith(" on articles")]
        assert scans == ["Index Only Scan on articles"], nodes
        assert not {"Sort", "Incremental Sort"} & set(nodes), nodes


@pytest.mark.usefixtures("ten_thousand_articles")
@pytest.mark.parametrize("sort", ["newest", "oldest"])
def test_category_and_author_together_still_use_an_index(session: Session, sort: str) -> None:
    selected = {"category": "カテゴリ 2", "author": "著者 1", "sort": sort}
    for query in first_and_last_page(session, selected):
        nodes = plan_nodes(session, select_page_ids(query))

        assert "Seq Scan on articles" not in nodes, nodes
