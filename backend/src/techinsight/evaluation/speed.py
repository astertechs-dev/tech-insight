"""API に同じ操作を繰り返し頼んで、応答時間を測る。"""

from collections.abc import Callable
from math import ceil
from statistics import median, quantiles
from time import perf_counter
from typing import Any

from techinsight.evaluation.accuracy import read_questions
from techinsight.evaluation.measure import Measure

TIMES = 40
LIMIT = 500  # ミリ秒

type Get = Callable[..., Any]  # パスと条件を渡すと、応答の JSON を返す


def measure_speed(get: Get) -> list[Measure]:
    """操作ごとに、100 回のうち 95 回が収まる時間を、基準と比べる。"""
    newest = get("/articles", per_page=TIMES)
    ids = [article["id"] for article in newest["items"]]
    last_page = ceil(newest["total"] / 20)
    # 「ci」は短いので索引を使えず、「article」はすべての記事にあるので、時間がかかる
    words = ["redis", "kubernetes deployment", "react state", "ci", "article"]
    questions = [question.q for question in read_questions().answered]
    narrowed = {"category": "Backend", "author": "Sato"}

    operations: dict[str, Callable[[int], object]] = {
        "一覧": lambda n: get("/articles", page=n + 1),
        "一覧の最後のページ": lambda _: get("/articles", page=last_page),
        "絞り込んだ一覧": lambda _: get("/articles", year=2024, **narrowed),
        "絞り込みの選択肢": lambda _: get("/articles/facets", **narrowed),
        "記事の全文": lambda n: get(f"/articles/{ids[n % len(ids)]}"),
        "内容の近い記事": lambda n: get(f"/articles/{ids[n % len(ids)]}/related"),
        "キーワード検索": lambda n: get("/search/keyword", q=words[n % len(words)]),
        "意味検索": lambda n: get("/search/semantic", q=questions[n]),
        "絞り込んだ意味検索": lambda n: get("/search/semantic", q=questions[n], **narrowed),
    }
    return [measure_operation(name, request) for name, request in operations.items()]


def measure_operation(name: str, request: Callable[[int], object]) -> Measure:
    request(0)  # 初めての 1 回だけにかかる準備の時間は、数えない
    times = []
    for number in range(TIMES):
        started = perf_counter()
        request(number)
        times.append((perf_counter() - started) * 1000)
    p95 = quantiles(times, n=20)[-1]
    return Measure(
        f"{name}（中央値 {median(times):.0f} ミリ秒、最長 {max(times):.0f} ミリ秒）",
        f"{p95:.0f} ミリ秒",
        f"{LIMIT} ミリ秒以内",
        p95 <= LIMIT,
    )
