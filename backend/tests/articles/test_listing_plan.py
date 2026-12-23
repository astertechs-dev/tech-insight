"""記事が 1 万件に増えても、1 ページ分を素早く選べることを、PostgreSQL の手順で確かめる。"""

import math
from typing import Any

import pytest
from conftest import plan_nodes
from sqlalchemy.orm import Session

from techinsight.articles.queries import list_articles, select_page_ids
from techinsight.articles.schemas import ArticleListQuery


def first_and_last_page(session: Session, selected: dict[str, Any]) -> list[ArticleListQuery]:
    first = ArticleListQuery.model_validate(selected)
    total = list_articles(session, first).total
    assert total > first.per_page
    return [first, first.model_copy(update={"page": math.ceil(total / first.per_page)})]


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
    ten_thousand_articles: Session, selected: dict[str, str | int], sort: str
) -> None:
    for query in first_and_last_page(ten_thousand_articles, selected | {"sort": sort}):
        nodes = plan_nodes(ten_thousand_articles, select_page_ids(query))

        scans = [node for node in nodes if node.endswith(" on articles")]
        assert scans == ["Index Only Scan on articles"], nodes
        assert not {"Sort", "Incremental Sort"} & set(nodes), nodes


@pytest.mark.parametrize("sort", ["newest", "oldest"])
def test_category_and_author_together_still_use_an_index(
    ten_thousand_articles: Session, sort: str
) -> None:
    selected = {"category": "カテゴリ 2", "author": "著者 1", "sort": sort}
    for query in first_and_last_page(ten_thousand_articles, selected):
        nodes = plan_nodes(ten_thousand_articles, select_page_ids(query))

        assert "Seq Scan on articles" not in nodes, nodes
