"""記事が 1 万件に増えても、キーワード検索に索引が使われることを、PostgreSQL の手順で確かめる。"""

import pytest
from conftest import plan_nodes
from sqlalchemy import text
from sqlalchemy.orm import Session

from techinsight.config import Settings
from techinsight.database import build_engine
from techinsight.search.keyword import search_by_keyword, select_page
from techinsight.search.schemas import KeywordQuery


@pytest.mark.parametrize(
    "q",
    [
        pytest.param("9876", id="英数字"),
        pytest.param("コンテナ", id="日本語"),
        pytest.param("監視 コンテナ", id="2 文字の語と一緒に"),
    ],
)
def test_search_uses_the_index(ten_thousand_articles: Session, q: str) -> None:
    nodes = plan_nodes(ten_thousand_articles, select_page(KeywordQuery(q=q)))

    assert "Bitmap Index Scan on ix_articles_search_text" in nodes, nodes
    assert "Seq Scan on articles" not in nodes, nodes


@pytest.mark.usefixtures("ten_thousand_articles")
def test_repeated_search_is_planned_for_its_words(settings: Settings) -> None:
    """同じ接続で繰り返しても、語を見ずに決めた手順に切り替わらない。切り替わると、数倍遅くなる。"""
    engine = build_engine(str(settings.database_url))
    with Session(engine) as session:
        for _ in range(12):
            search_by_keyword(session, KeywordQuery(q="記事"))
        statements, reused = session.execute(
            text("SELECT count(*), sum(generic_plans) FROM pg_prepared_statements")
        ).one()
    engine.dispose()

    assert statements > 0
    assert reused == 0
