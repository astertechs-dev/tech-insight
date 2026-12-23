"""運用で使うコマンド。"""

import argparse
import json
import sys
from collections.abc import Sequence
from pathlib import Path

from pydantic import PostgresDsn
from sqlalchemy.orm import Session

from techinsight.config import Settings
from techinsight.database import build_job_engine
from techinsight.importing.csv_file import InvalidCsvError, read_articles
from techinsight.importing.service import import_articles
from techinsight.main import create_app


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="techinsight", description="TechInsight の運用に使う")
    commands = parser.add_subparsers(required=True)

    command = commands.add_parser("import", help="CSV の記事のうち、まだない行を取り込む")
    command.add_argument("path", type=Path, help="CSV ファイル")
    command.set_defaults(run=_import)

    command = commands.add_parser("openapi", help="API の定義を JSON で出力する")
    command.set_defaults(run=_openapi)

    args = parser.parse_args(argv)
    exit_code: int = args.run(args)
    return exit_code


def _import(args: argparse.Namespace) -> int:
    path: Path = args.path
    try:
        rows = read_articles(path)
    except InvalidCsvError as error:
        print(f"{path.name} を取り込めない。記事は 1 件も変えていない。", file=sys.stderr)
        print(*(f"  {reason}" for reason in error.reasons), sep="\n", file=sys.stderr)
        return 1

    with Session(build_job_engine(str(Settings().database_url))) as session:
        added = import_articles(session, rows)
        session.commit()
    print(f"{path.name} の {len(rows):,} 行のうち、{added:,} 件を取り込んだ")
    return 0


def _openapi(_: argparse.Namespace) -> int:
    # 定義を作るだけで、データベースにはつながない
    app = create_app(Settings(database_url=PostgresDsn("postgresql+psycopg://localhost")))
    print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))
    return 0
