"""まだベクトルのない記事を、API の裏側で計算する。

投稿と更新では、その場で計算して保存する。ここで計算するのは、CSV から取り込んだ記事、その場では
計算できなかった記事、モデルを変えた後のすべての記事である。
"""

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from threading import Event, Thread
from time import perf_counter, sleep

from sqlalchemy.orm import Session, sessionmaker

from techinsight.embedding.embedder import Embedder
from techinsight.embedding.store import delete_unused, find_missing, store_vector

logger = logging.getLogger(__name__)

INTERVAL = 60  # 秒
PATIENCE = 5  # 秒。この間に 1 件も計算が進まなければ、誰も計算していないとみなす


@contextmanager
def backfilling(sessions: sessionmaker[Session], embedder: Embedder) -> Iterator[None]:
    """この間、別のスレッドで計算を続ける。抜けるときは、計算中の 1 件が終わるのを待つ。"""
    stopping = Event()
    thread = Thread(
        target=_run,
        args=(sessions, embedder, stopping),
        name="backfill",
        daemon=True,  # 後片付けをせずに終わるときも、このスレッドがプロセスを引き止めない
    )
    thread.start()
    try:
        yield
    finally:
        stopping.set()
        thread.join()


def _run(sessions: sessionmaker[Session], embedder: Embedder, stopping: Event) -> None:
    """起動した直後と、その後は一定の間隔で、足りないベクトルを計算する。"""
    while not stopping.is_set():
        try:
            fill(sessions, embedder, stopping)
        except Exception:  # データベースが止まっていても、次の回に続きから計算できる
            logger.exception("ベクトルを計算できなかった。%d 秒後にやり直す", INTERVAL)
        stopping.wait(INTERVAL)


def finish(sessions: sessionmaker[Session], embedder: Embedder) -> None:
    """すべてのベクトルをそろえる。API が裏側で計算していれば終わるのを待ち、残った分を計算する。

    同じ計算機で一緒に計算すると、CPU を奪い合って、かえって遅くなる。
    """

    def count() -> int:
        with sessions() as session:
            return len(find_missing(session, embedder.name))

    missing = count()
    while missing:
        logger.info("ベクトルの計算が終わるのを待っている（残り %d 種類）", missing)
        sleep(PATIENCE)
        before, missing = missing, count()
        if missing >= before:  # ほかには誰も計算していない
            break
    fill(sessions, embedder, Event())


def fill(sessions: sessionmaker[Session], embedder: Embedder, stopping: Event) -> None:
    """足りないベクトルを、すべて計算する。1 件ずつ確定するので、途中で止めても無駄にならない。"""
    with sessions.begin() as session:
        delete_unused(session)
    # 消すのを確定してから探す。消したものと同じ内容の記事が、その間に投稿されていても見つけられる
    with sessions() as session:
        missing = find_missing(session, embedder.name)
    if not missing:
        return

    logger.info("%d 種類の内容のベクトルを計算する", len(missing))
    started = perf_counter()
    for content_key in missing:
        if stopping.is_set():
            return
        with sessions() as session:
            store_vector(session, embedder, content_key)
    logger.info("ベクトルを計算し終えた（%.0f 秒）", perf_counter() - started)
