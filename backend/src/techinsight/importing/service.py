"""CSV の行を記事として保存する。"""

from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from techinsight.articles.models import Article, Category
from techinsight.importing.csv_file import CsvArticle
from techinsight.importing.models import ImportedRow


def import_articles(session: Session, rows: Sequence[CsvArticle]) -> int:
    """まだ取り込んでいない行だけを記事にして、その件数を返す。確定は、呼び出した側がする。"""
    new_rows = _claim(session, rows)
    categories = _find_or_create_categories(session, {row.category for row in new_rows})
    # 記事の id は新しく振る。画面で投稿した記事と、後から CSV に加わる行の番号がぶつからない
    session.add_all(
        Article(
            title=row.title,
            content=row.content,
            author=row.author,
            category=categories[row.category],
            published_at=row.published_at,
        )
        for row in new_rows
    )
    session.flush()
    return len(new_rows)


def _claim(session: Session, rows: Sequence[CsvArticle]) -> list[CsvArticle]:
    """取り込みの記録を先に付け、付けられた行だけを返す。

    同時に 2 つ動いたときは、後のほうが先の確定を待つので、同じ行が 2 回入らない。
    """
    if not rows:
        return []
    claimed = session.scalars(
        insert(ImportedRow).on_conflict_do_nothing().returning(ImportedRow.csv_id),
        [{"csv_id": row.id} for row in rows],
    )
    new_ids = set(claimed)
    return [row for row in rows if row.id in new_ids]


def _find_or_create_categories(session: Session, names: set[str]) -> dict[str, Category]:
    categories = {
        category.name: category
        for category in session.scalars(select(Category).where(Category.name.in_(names)))
    }
    for name in sorted(names - categories.keys()):
        categories[name] = Category(name=name)
        session.add(categories[name])
    return categories
