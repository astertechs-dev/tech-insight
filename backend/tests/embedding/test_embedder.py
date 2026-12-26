"""本物のモデルで、ベクトルの性質を確かめる。モデルは `make setup` で用意する。"""

import os
import subprocess
import sys
from pathlib import Path
from threading import Thread
from time import sleep

import numpy as np
import pytest
from conftest import BACKEND

from techinsight.embedding.embedder import OnnxEmbedder
from techinsight.embedding.models import DIMENSIONS


@pytest.fixture(scope="module")
def model() -> OnnxEmbedder:
    return OnnxEmbedder(BACKEND / "model")


@pytest.mark.parametrize(
    "question",
    [
        "サーバーを止めずに新しい版を公開するには？",
        "How do I release a new version without stopping the service?",
    ],
)
def test_question_is_closest_to_the_article_that_answers_it(
    model: OnnxEmbedder, question: str
) -> None:
    articles = {
        "Zero-downtime deployment": "Shift traffic to the new containers step by step.",
        "Styling buttons with CSS": "Use variables to keep colors and spacing consistent.",
        "Reading a confusion matrix": "Compare precision and recall for each class.",
    }
    query = model.embed_query(question)

    similarity = {title: query @ model.embed_document(title, articles[title]) for title in articles}

    assert max(similarity, key=lambda title: similarity[title]) == "Zero-downtime deployment"


def test_article_without_content_is_not_closer_than_a_relevant_one(model: OnnxEmbedder) -> None:
    query = model.embed_query("デプロイで画面が落ちる時間をなくしたい")

    relevant = model.embed_document(
        "Zero-downtime deployment", "Shift traffic to the new containers step by step."
    )
    without_content = model.embed_document("テスト", "テスト")

    assert query @ relevant > query @ without_content


def test_vector_has_the_size_of_the_column_and_length_1(model: OnnxEmbedder) -> None:
    vector = model.embed_document("題名", "本文")

    assert vector.shape == (DIMENSIONS,)
    assert np.linalg.norm(vector) == pytest.approx(1)


def test_words_reserved_by_the_model_are_read_as_ordinary_text(model: OnnxEmbedder) -> None:
    """画像などの置き場所を表す語が記事にあっても、計算に失敗しない。"""
    vector = model.embed_document("<|image|> の使い方", "<eos> <|audio|> <|video|>")

    assert np.isfinite(vector).all()


def test_only_the_beginning_of_a_long_article_is_used(model: OnnxEmbedder) -> None:
    beginning = "Redis の期限を決める。" * 200

    vector = model.embed_document("題名", beginning + "この先は読まない。")

    assert vector == pytest.approx(model.embed_document("題名", beginning + "ここも読まない。"))


def test_question_does_not_wait_for_a_long_article(model: OnnxEmbedder) -> None:
    article = Thread(target=model.embed_document, args=("題名", "Redis の期限を決める。" * 200))
    article.start()
    sleep(0.1)  # 記事の計算が始まるのを待つ

    model.embed_query("期限の決め方")

    assert article.is_alive()
    article.join()


@pytest.mark.parametrize(("cpus", "threads"), [(24, 4), (2, 2)])
def test_model_uses_only_a_few_threads(
    monkeypatch: pytest.MonkeyPatch, cpus: int, threads: int
) -> None:
    """CPU の数だけ使うと、スレッドどうしが待ち合って、かえって遅くなる。"""
    monkeypatch.setattr(os, "process_cpu_count", lambda: cpus)

    model = OnnxEmbedder(BACKEND / "model")

    assert model._model.get_session_options().intra_op_num_threads == threads


def test_nothing_is_prepared_for_sending_usage_to_the_outside(tmp_path: Path) -> None:
    """ONNX Runtime が利用状況を送るときは、まず、端末を見分ける番号をホームに書き込む。"""
    environment = os.environ | {"HOME": str(tmp_path)}
    environment.pop("ORT_DISABLE_TELEMETRY", None)
    environment.pop("XDG_CACHE_HOME", None)

    subprocess.run(
        [sys.executable, "-c", "import techinsight.embedding.embedder"],
        env=environment,
        check=True,
    )

    assert list(tmp_path.rglob("*")) == []
