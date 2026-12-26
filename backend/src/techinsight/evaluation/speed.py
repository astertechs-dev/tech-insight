"""API に同じ操作を繰り返し頼んで、応答時間を測る。"""

from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from math import ceil
from statistics import median, quantiles
from time import perf_counter
from typing import Any

from techinsight.evaluation.accuracy import read_questions
from techinsight.evaluation.measure import Measure

TIMES = 100  # 少ないと、たまたま遅かった 2、3 回だけで、基準を超えたことになる
LIMIT = 500  # ミリ秒

PEOPLE = 10  # 同時に頼む人数
LIMIT_TOGETHER = 3_000  # ミリ秒。画面のサーバーは、これより長くは待たず、枠だけを先に返す

RANKING_PER_PAGE = 100  # 画面が、質問に近い記事を 1 度に受け取る件数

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

    def rank(number: int, **filters: str) -> object:
        q = questions[number % len(questions)]
        return get("/search/semantic", q=q, per_page=RANKING_PER_PAGE, **filters)

    operations: dict[str, Callable[[int], object]] = {
        "一覧": lambda n: get("/articles", page=n % last_page + 1),
        "一覧の最後のページ": lambda _: get("/articles", page=last_page),
        "絞り込んだ一覧": lambda _: get("/articles", year=2024, **narrowed),
        "絞り込みの選択肢": lambda _: get("/articles/facets", **narrowed),
        "記事の全文": lambda n: get(f"/articles/{ids[n % len(ids)]}"),
        "内容の近い記事": lambda n: get(f"/articles/{ids[n % len(ids)]}/related"),
        "キーワード検索": lambda n: get("/search/keyword", q=words[n % len(words)]),
        "意味検索": rank,
        "絞り込んだ意味検索": lambda n: rank(n, **narrowed),
    }
    return [
        *(measure_operation(name, request) for name, request in operations.items()),
        measure_together(f"{PEOPLE} 人が同時に頼む意味検索", rank),
    ]


def measure_operation(name: str, request: Callable[[int], object]) -> Measure:
    """1 回ずつ、前の応答を受け取ってから次を頼む。"""
    request(0)  # 初めての 1 回だけにかかる準備の時間は、数えない
    return _judge(name, [_time(request, number) for number in range(TIMES)], LIMIT)


def measure_together(name: str, request: Callable[[int], object]) -> Measure:
    """全員が一斉に頼み、全員が応答を受け取ってから次を頼む。"""
    request(0)
    times: list[float] = []
    with ThreadPoolExecutor(PEOPLE) as people:
        for first in range(0, TIMES, PEOPLE):
            numbers = range(first, first + PEOPLE)
            times += people.map(lambda number: _time(request, number), numbers)
    return _judge(name, times, LIMIT_TOGETHER)


def _time(request: Callable[[int], object], number: int) -> float:
    started = perf_counter()
    request(number)
    return (perf_counter() - started) * 1000


def _judge(name: str, times: Sequence[float], limit: int) -> Measure:
    p95 = quantiles(times, n=20)[-1]
    return Measure(
        f"{name}（中央値 {median(times):.0f} ミリ秒、最長 {max(times):.0f} ミリ秒）",
        f"{p95:.0f} ミリ秒",
        f"{limit} ミリ秒以内",
        p95 <= limit,
    )
