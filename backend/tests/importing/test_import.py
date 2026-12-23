import csv
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

import pytest
from conftest import BACKEND
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from techinsight import cli
from techinsight.articles.models import Article, Category
from techinsight.importing.csv_file import CsvArticle, InvalidCsvError, read_articles
from techinsight.importing.service import import_articles

ARTICLES_CSV = BACKEND.parent / "data" / "articles.csv"

ROW = {
    "id": "1",
    "title": "Redis のキャッシュ設計",
    "content": "期限を必ず付ける。",
    "author": "Sato",
    "category": "Backend",
    "published_at": "2025-01-31 09:00:00",
}


def write_csv(path: Path, *rows: dict[str, str], encoding: str = "utf-8") -> Path:
    file = path / "articles.csv"
    with file.open("w", encoding=encoding, newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(ROW))
        writer.writeheader()
        writer.writerows(rows)
    return file


def count_articles(session: Session) -> int:
    session.expire_all()
    return session.scalars(select(func.count()).select_from(Article)).one()


def test_supplied_articles_are_imported_once(session: Session) -> None:
    rows = read_articles(ARTICLES_CSV)

    assert import_articles(session, rows) == 1000
    session.commit()
    assert import_articles(session, rows) == 0
    session.commit()

    assert count_articles(session) == 1000
    names = session.scalars(select(Category.name).order_by(Category.name)).all()
    assert names == ["AI/ML", "Backend", "DevOps", "Frontend"]


def test_edited_and_deleted_articles_stay_as_they_are(session: Session, tmp_path: Path) -> None:
    rows = read_articles(write_csv(tmp_path, ROW, ROW | {"id": "2"}))
    import_articles(session, rows)
    session.commit()
    edited, deleted = session.scalars(select(Article).order_by(Article.id))
    edited.title = "書き直した題名"
    session.delete(deleted)
    session.commit()

    added_later = read_articles(write_csv(tmp_path, ROW, ROW | {"id": "2"}, ROW | {"id": "3"}))
    assert import_articles(session, added_later) == 1
    session.commit()

    titles = session.scalars(select(Article.title).order_by(Article.id)).all()
    assert titles == ["書き直した題名", ROW["title"]]


def test_time_without_zone_is_japan_time(session: Session, tmp_path: Path) -> None:
    import_articles(session, read_articles(write_csv(tmp_path, ROW)))
    session.commit()

    article = session.scalars(select(Article)).one()
    assert article.published_at == datetime(2025, 1, 31, 0, 0, tzinfo=UTC)


def test_plain_text_follows_markdown_content(session: Session, tmp_path: Path) -> None:
    import_articles(session, read_articles(write_csv(tmp_path, ROW | {"content": "# 見出し"})))
    session.commit()
    article = session.scalars(select(Article)).one()
    assert article.body_text == "見出し"

    article.content = "**書き直した**本文"
    session.commit()

    assert article.body_text == "書き直した本文"


def test_every_problem_is_reported_with_its_line(tmp_path: Path) -> None:
    file = write_csv(
        tmp_path,
        ROW | {"content": "改行を\n含む本文"},
        ROW | {"id": "2", "title": " ", "published_at": "2025-02-30"},
        ROW | {"id": "abc", "author": "あ" * 101},
        ROW,
    )

    with pytest.raises(InvalidCsvError) as caught:
        read_articles(file)

    assert caught.value.reasons == [
        "4 行目の title: 入力してください",
        "4 行目の published_at: 2026-01-31T09:00 のような形の日時を入力してください",
        "5 行目の id: 整数を入力してください",
        "5 行目の author: 100 文字以内で入力してください",
        "6 行目の id: 2 行目と同じ番号である",
    ]


def test_blank_lines_do_not_shift_line_numbers(tmp_path: Path) -> None:
    """読めなくなる行があっても、それより前の間違いと一緒に知らせる。"""
    file = tmp_path / "articles.csv"
    lines = [",".join(ROW), "", "", "1,,本文,Sato,Backend,2025-01-31", "", '2,"閉じていない']
    file.write_text("\n".join(lines), encoding="utf-8")

    with pytest.raises(InvalidCsvError) as caught:
        read_articles(file)

    assert caught.value.reasons == [
        "4 行目の title: 入力してください",
        "6 行目: CSV として読めない（unexpected end of data）",
    ]


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("", "1 行目: 見出しに author、category、content、id、published_at、title がない"),
        ("\nid,title,content,author,category\n", "2 行目: 見出しに published_at がない"),
        (",".join(ROW) + "\n1,題名だけ\n", "2 行目: 列の数が見出しと合わない"),
        (",".join(ROW) + '\n1,"閉じていない', "2 行目: CSV として読めない"),
    ],
)
def test_broken_files_are_explained(tmp_path: Path, text: str, reason: str) -> None:
    file = tmp_path / "articles.csv"
    file.write_text(text, encoding="utf-8")

    with pytest.raises(InvalidCsvError) as caught:
        read_articles(file)

    assert caught.value.reasons[0].startswith(reason)


def test_encodings_from_spreadsheets(tmp_path: Path) -> None:
    assert len(read_articles(write_csv(tmp_path, ROW, encoding="utf-8-sig"))) == 1

    with pytest.raises(InvalidCsvError, match="UTF-8"):
        read_articles(write_csv(tmp_path, ROW, encoding="cp932"))


def test_command_changes_nothing_when_a_row_is_wrong(
    session: Session, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    file = write_csv(tmp_path, ROW, ROW | {"id": "2", "category": ""})

    assert cli.main(["import", str(file)]) == 1

    assert "3 行目の category: 入力してください" in capsys.readouterr().err
    assert count_articles(session) == 0


def test_command_reports_how_many_were_added(
    session: Session, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    file = write_csv(tmp_path, ROW)

    assert cli.main(["import", str(file)]) == 0
    assert "1 行のうち、1 件を取り込んだ" in capsys.readouterr().out
    assert cli.main(["import", str(file)]) == 0
    assert "1 行のうち、0 件を取り込んだ" in capsys.readouterr().out
    assert count_articles(session) == 1


def test_second_import_waits_for_the_first(session: Session, engine: Engine) -> None:
    """2 つの環境が同時に起動しても、同じ行が 2 回入らない。"""
    rows = [CsvArticle.model_validate(ROW)]
    import_articles(session, rows)  # まだ確定していない

    def import_again() -> int:
        with Session(engine) as other:
            added = import_articles(other, rows)
            other.commit()
            return added

    with ThreadPoolExecutor() as pool:
        second = pool.submit(import_again)
        with pytest.raises(TimeoutError):
            second.result(timeout=0.3)
        session.commit()
        assert second.result(timeout=5) == 0
    assert count_articles(session) == 1


def test_rows_with_many_ids_are_claimed_in_one_go(session: Session) -> None:
    """1 万件でも、1 回の起動のうちに終わる。"""
    rows = [CsvArticle.model_validate(ROW | {"id": str(number)}) for number in range(1, 10_001)]

    assert import_articles(session, rows) == 10_000
