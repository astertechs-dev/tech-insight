"""ベクトルのない記事が、後から計算されることを確かめる。CSV から取り込んだ記事が、これに当たる。"""

from threading import Event
from time import monotonic, sleep

import pytest
from conftest import AddArticle, FakeEmbedder
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session, sessionmaker

from techinsight.config import Settings
from techinsight.embedding import backfill
from techinsight.embedding.models import ArticleVector
from techinsight.embedding.store import find_missing, store_vector
from techinsight.main import create_app


def fill(engine: Engine, embedder: FakeEmbedder) -> list[str]:
    """足りないベクトルを計算し、そのために読んだ記事の題名を返す。"""
    before = len(embedder.computed)
    backfill.fill(sessionmaker(engine), embedder, Event())
    return sorted(embedder.computed[before:])


def test_only_missing_vectors_are_computed(engine: Engine, add_article: AddArticle) -> None:
    embedder = FakeEmbedder()
    add_article(title="A")
    add_article(title="A", author="Suzuki")
    add_article(title="B")
    assert fill(engine, embedder) == ["A", "B"]
    assert fill(engine, embedder) == []

    add_article(title="C")
    assert fill(engine, embedder) == ["C"]


def test_changing_the_model_recomputes_every_vector(
    engine: Engine, session: Session, add_article: AddArticle
) -> None:
    add_article(title="A")
    add_article(title="B")
    fill(engine, FakeEmbedder("old"))

    assert fill(engine, FakeEmbedder("new")) == ["A", "B"]
    assert session.scalars(select(ArticleVector.model)).all() == ["new", "new"]


def test_vectors_no_longer_used_are_removed(
    engine: Engine, session: Session, add_article: AddArticle
) -> None:
    kept, edited, deleted = (add_article(title=title) for title in ("A", "B", "C"))
    embedder = FakeEmbedder()
    fill(engine, embedder)

    edited.title = "A"
    session.delete(deleted)
    session.commit()

    assert fill(engine, embedder) == []
    assert session.scalars(select(ArticleVector.content_key)).all() == [kept.content_key]


def test_computing_stops_between_articles(engine: Engine, add_article: AddArticle) -> None:
    """止めるように言われたら、残りを次の起動に回す。"""
    add_article(title="A")
    add_article(title="B")
    stopping = Event()

    class Stopper(FakeEmbedder):
        def embed_document(self, title, text):  # type: ignore[no-untyped-def]
            stopping.set()
            return super().embed_document(title, text)

    backfill.fill(sessionmaker(engine), Stopper(), stopping)

    assert len(fill(engine, FakeEmbedder())) == 1


def test_finishing_waits_while_others_compute(
    engine: Engine, add_article: AddArticle, monkeypatch: pytest.MonkeyPatch
) -> None:
    """ほかが 1 件ずつ計算している間は待ち、止まったら、残りを自分で計算する。"""
    for title in ("A", "B", "C", "D"):
        add_article(title=title)
    others, embedder = FakeEmbedder(), FakeEmbedder()
    others_compute = iter([1, 1, 0])

    def wait(_: float) -> None:
        with Session(engine) as session:
            for content_key in find_missing(session, "fake")[: next(others_compute)]:
                store_vector(session, others, content_key)

    monkeypatch.setattr(backfill, "sleep", wait)

    backfill.finish(sessionmaker(engine), embedder)

    assert (len(others.computed), len(embedder.computed)) == (2, 2)
    assert next(others_compute, None) is None


def test_running_api_computes_in_the_background(
    settings: Settings, session: Session, add_article: AddArticle
) -> None:
    add_article()

    with TestClient(create_app(settings, FakeEmbedder())):
        deadline = monotonic() + 5
        while not session.scalars(select(ArticleVector.model)).all():
            assert monotonic() < deadline, "ベクトルが計算されない"
            sleep(0.01)


def test_failure_does_not_end_the_background_work(monkeypatch: pytest.MonkeyPatch) -> None:
    failures = [ConnectionError("データベースが止まっている")]
    recovered = Event()

    def fail_once(*_: object) -> None:
        if failures:
            raise failures.pop()
        recovered.set()

    monkeypatch.setattr(backfill, "fill", fail_once)
    monkeypatch.setattr(backfill, "INTERVAL", 0.01)

    with backfill.backfilling(sessionmaker(), FakeEmbedder()):
        assert recovered.wait(5)
