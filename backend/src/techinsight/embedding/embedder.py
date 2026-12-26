"""文章からベクトルを計算する。"""

import os
from pathlib import Path
from threading import Lock
from typing import Annotated, Protocol

import numpy as np
from fastapi import Depends, Request
from numpy.typing import NDArray
from onnxruntime import InferenceSession, SessionOptions
from tokenizers import Tokenizer, Truncation

from techinsight.embedding.models import DIMENSIONS

type Vector = NDArray[np.float32]

MAX_TOKENS = 1024  # これより長い記事は、始めの部分だけを使う

# 1 件の計算を分担するスレッドの数。決めないと CPU の数だけ使い、待ち合う時間が増えて、遅くなる。
# 24 スレッドの計算機では、4 つのときが、決めないときの 4 倍ほど速く、8 つに増やしても変わらなかった
MAX_THREADS = 4

# 質問のベクトルから、中身のない質問のベクトルを、この割合だけ引く。引かないと、「テスト」のような
# 短い記事が、どの質問とも近くなる。割合の決め方は docs/adr/0002 に書いた
EMPTY_QUESTIONS = ("", "質問", "question")
EMPTY_SHARE = 0.5


class Embedder(Protocol):
    """意味が近い文章ほど、向きの近いベクトルにする。"""

    @property
    def name(self) -> str:
        """ベクトルの作り方の名前。作り方が違うベクトルどうしは比べられないので、一緒に保存する。"""

    def embed_query(self, query: str) -> Vector: ...

    def embed_document(self, title: str, text: str) -> Vector: ...


class OnnxEmbedder:
    """EmbeddingGemma 2 を、API のプロセスの中で動かす。選んだ理由は docs/adr/0001 に書いた。"""

    # モデル、次元、記事の渡し方のどれかを変えたら、この名前も変える。
    # 保存してあるベクトルは、名前が違えばすべて計算し直される
    name = "embeddinggemma-2-q4-384"

    def __init__(self, directory: Path) -> None:
        tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
        tokenizer.truncation = Truncation(max_length=MAX_TOKENS)
        self._tokenizer = tokenizer.compile()
        options = SessionOptions()
        options.intra_op_num_threads = min(MAX_THREADS, os.process_cpu_count() or 1)
        self._model = InferenceSession(
            directory / "model_q4.onnx", options, providers=["CPUExecutionProvider"]
        )
        # 同時に計算しても少ししか速くならず、使うメモリが件数の分だけ増えるので、1 件ずつ計算する。
        # 質問は記事とは別の列に並べる。長い記事の計算には 1 秒以上かかり、投稿が重なると長く待つ
        self._articles = Lock()
        self._questions = Lock()
        self._empty: Vector = np.mean([self._embed_question(q) for q in EMPTY_QUESTIONS], axis=0)

    def embed_query(self, query: str) -> Vector:
        return _to_length_1(self._embed_question(query) - EMPTY_SHARE * self._empty)

    def embed_document(self, title: str, text: str) -> Vector:
        # 題名は、専用の欄（title:）に入れるより本文の先頭に置くほうが、記事をよく見つけられた
        with self._articles:
            return self._embed(f"title: none | text: {title}\n{text}")

    def _embed_question(self, question: str) -> Vector:
        with self._questions:
            return self._embed(f"task: search result | query: {question}")

    def _embed(self, text: str) -> Vector:
        # 記事に <|image|> のような、モデルにとって特別な語が書かれていても、ただの文字として読む
        ids = self._tokenizer.encode(text, encode_special_tokens=True).ids
        tokens = np.array([ids], dtype=np.int64)
        no_media = np.empty((0, 512), dtype=np.float32)  # 画像、動画、音声は渡さない
        inputs = {
            "input_ids": tokens,
            "attention_mask": np.ones_like(tokens),
            "image_features": no_media,
            "video_features": no_media,
            "audio_features": no_media,
        }
        [vectors] = self._model.run(["sentence_embedding"], inputs)
        # 重要な情報ほど前の次元に集まるように作られたモデルなので、前から必要な数だけを使う
        return _to_length_1(vectors[0, :DIMENSIONS])


def _to_length_1(vector: Vector) -> Vector:
    return vector / np.linalg.norm(vector)


def get_embedder(request: Request) -> Embedder:
    embedder: Embedder = request.app.state.embedder
    return embedder


EmbedderDep = Annotated[Embedder, Depends(get_embedder)]
