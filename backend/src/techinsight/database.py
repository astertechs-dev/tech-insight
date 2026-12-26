"""データベースへの接続。"""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Engine, MetaData, NullPool, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """すべての表の親。制約と索引の名前の付け方を決め、マイグレーションから確実に指せるようにする。"""

    metadata = MetaData(
        naming_convention={
            "pk": "pk_%(table_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        }
    )


# データベースが応答しないときに、待ち続けて画面まで固まらないようにするための上限
_CONNECT_ARGS = {
    "connect_timeout": 3,  # つながるまで（秒）
    "tcp_user_timeout": 5_000,  # 送ったデータが届いたと分かるまで（ミリ秒）
    "options": (
        "-c statement_timeout=10s"  # 1 つの問い合わせ
        " -c lock_timeout=3s"  # ほかの書き込みが終わるのを待つ時間
        " -c idle_in_transaction_session_timeout=30s"  # 書きかけのままの放置
        # 日時は、データベースの設定によらず UTC で受け取る
        " -c timezone=UTC"
        # 繰り返した問い合わせも、毎回、渡した値に合った手順で実行する。値を見ずに決めた手順を
        # 使い回すと、多くの記事に含まれる語の検索が数倍遅くなる
        " -c plan_cache_mode=force_custom_plan"
        # 問い合わせを機械語に変えて実行する仕組み（JIT）は使わない。どれも短い時間で終わるので、
        # 機械語に変える時間のほうが長い。1 万件の意味検索では、13 ミリ秒ほど長くなっていた
        " -c jit=off"
    ),
}


def build_engine(url: str) -> Engine:
    """API が使う接続を用意する。実際につなぐのは、最初の問い合わせのとき。"""
    return create_engine(
        url,
        # 前に使った接続が切れていたら、問い合わせの前につなぎ直す
        pool_pre_ping=True,
        pool_timeout=5,
        connect_args=_CONNECT_ARGS,
        hide_parameters=True,  # SQL のエラーから、記事の本文や検索した語がログに残るのを防ぐ
    )


def build_probe(url: str) -> Engine:
    """つながるかどうかを確かめるためだけの接続を用意する。

    使い回す接続では、データベースが固まったときに返事を待ち続けてしまう。毎回つなぎ直せば、
    つながるまでの上限の時間で必ず終わる。
    """
    return create_engine(url, poolclass=NullPool, connect_args=_CONNECT_ARGS)


def build_job_engine(url: str) -> Engine:
    """マイグレーションや取り込みのように、1 回だけ動く処理が使う接続を用意する。

    画面が待っているわけではないので、時間の上限を付けず、終わるまで続ける。
    """
    return create_engine(url, poolclass=NullPool)


def get_session(request: Request) -> Iterator[Session]:
    """リクエスト 1 件につき 1 つのセッションを渡す。確定は、書き込んだ側が明示する。"""
    sessions: sessionmaker[Session] = request.app.state.sessions
    with sessions() as session:
        yield session


def get_snapshot(request: Request) -> Iterator[Session]:
    """読むだけのリクエストに渡すセッション。何回に分けて読んでも、最初に読んだ時点の記事が見える。

    途中でほかの人が書き込んでも、一覧と件数のような、1 つの応答に入れる値どうしが食い違わない。
    """
    snapshots: sessionmaker[Session] = request.app.state.snapshots
    with snapshots() as session:
        yield session


SessionDep = Annotated[Session, Depends(get_session)]
SnapshotDep = Annotated[Session, Depends(get_snapshot)]
