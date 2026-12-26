"""運用で使うコマンド。"""

import argparse
import json
import logging
import os
import sys
from collections.abc import Sequence
from contextlib import closing
from http import HTTPStatus
from http.client import HTTPConnection
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from pydantic import PostgresDsn
from sqlalchemy.orm import Session, sessionmaker

from techinsight.config import Settings
from techinsight.database import build_job_engine
from techinsight.embedding import backfill
from techinsight.embedding.embedder import OnnxEmbedder
from techinsight.evaluation.accuracy import NoAnswerError, measure_accuracy, read_questions
from techinsight.evaluation.measure import Measure
from techinsight.evaluation.speed import TIMES, measure_speed
from techinsight.importing.csv_file import InvalidCsvError, read_articles
from techinsight.importing.service import import_articles
from techinsight.main import create_app


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="techinsight", description="TechInsight の運用に使う")
    commands = parser.add_subparsers(required=True)

    command = commands.add_parser("import", help="CSV の記事のうち、まだない行を取り込む")
    command.add_argument("path", type=Path, help="CSV ファイル")
    command.set_defaults(run=_import)

    command = commands.add_parser(
        "evaluate", help="意味検索の正確さを測る。基準に届かないものがあれば、失敗として終わる"
    )
    command.set_defaults(run=_evaluate)

    command = commands.add_parser(
        "benchmark", help="API の応答時間を測る。基準より遅い操作があれば、失敗として終わる"
    )
    command.set_defaults(run=_benchmark)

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


def _evaluate(_: argparse.Namespace) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    settings = Settings()
    sessions = sessionmaker(build_job_engine(str(settings.database_url)))
    embedder = OnnxEmbedder(settings.model_path)
    backfill.finish(sessions, embedder)  # 足りないベクトルがあると、正しく測れない
    try:
        with sessions() as session:
            measures = measure_accuracy(session, embedder, read_questions())
    except NoAnswerError as error:
        print(f"「{error}」の正解になる記事がない。", file=sys.stderr)
        print("data/articles.csv を取り込んだデータベースで測ってください。", file=sys.stderr)
        return 1

    return _report(measures)


def _benchmark(_: argparse.Namespace) -> int:
    """同じコンテナで動いている API に、画面と同じように HTTP で頼む。"""

    def get(path: str, **params: str | int) -> Any:
        # 1 本の接続では、何人かが同時に頼めない
        with closing(HTTPConnection("127.0.0.1", 8000, timeout=60)) as api:
            api.request("GET", f"/api/v1{path}?{urlencode(params)}")
            response = api.getresponse()
            body = json.load(response)
        if response.status != HTTPStatus.OK:
            raise RuntimeError(f"{path} を読めない: {body}")
        return body

    total = get("/articles")["total"]
    print(f"記事は {total:,} 件、CPU の数は {os.process_cpu_count()}")
    print(f"どの操作も {TIMES} 回ずつ頼む。左の値は、100 回のうち 95 回が収まる時間")
    return _report(measure_speed(get))


def _report(measures: Sequence[Measure]) -> int:
    for measure in measures:
        result = "OK" if measure.passed else "NG"
        print(f"{result}  {measure.value}（{measure.limit}）  {measure.name}")
        print(*(f"      {q}\n" for q in measure.mistaken), sep="", end="")
    return 0 if all(measure.passed for measure in measures) else 1


def _openapi(_: argparse.Namespace) -> int:
    # 定義を作るだけで、データベースにはつながない
    app = create_app(Settings(database_url=PostgresDsn("postgresql+psycopg://localhost")))
    print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))
    return 0
