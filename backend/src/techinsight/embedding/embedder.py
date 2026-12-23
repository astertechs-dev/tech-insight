"""文章からベクトルを計算する。"""

from pathlib import Path
from threading import Lock
from typing import Annotated, Protocol

import numpy as np
from fastapi import Depends, Request
from numpy.typing import NDArray
from onnxruntime import InferenceSession
from tokenizers import Tokenizer, Truncation

from techinsight.embedding.models import DIMENSIONS

type Vector = NDArray[np.float32]

MAX_TOKENS = 1024  # これより長い記事は、始めの部分だけを使う


class Embedder(Protocol):
    """意味が近い文章ほど、向きの近いベクトルにする。"""

    @property
    def name(self) -> str:
        """ベクトルの作り方の名前。作り方が違うベクトルどうしは比べられないので、一緒に保存する。"""

    def embed_query(self, query: str) -> Vector: ...

    def embed_document(self, title: str, text: str) -> Vector: ...


class OnnxEmbedder:
    """EmbeddingGemma 2 を、API のプロセスの中で動かす。選んだ理由は docs/adr/0001 に書いた。"""

    # モデル、次元、文章の渡し方のどれかを変えたら、この名前も変える。
    # 保存してあるベクトルは、名前が違えばすべて計算し直される
    name = "embeddinggemma-2-q4-384"

    def __init__(self, directory: Path) -> None:
        tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
        tokenizer.truncation = Truncation(max_length=MAX_TOKENS)
        self._tokenizer = tokenizer.compile()
        self._model = InferenceSession(
            directory / "model_q4.onnx", providers=["CPUExecutionProvider"]
        )
        # 同時に計算しても少ししか速くならず、使うメモリが件数の分だけ増えるので、1 件ずつ計算する。
        # 質問は記事とは別の列に並べる。長い記事の計算には 1 秒以上かかり、投稿が重なると長く待つ
        self._articles = Lock()
        self._questions = Lock()

    def embed_query(self, query: str) -> Vector:
        with self._questions:
            return self._embed(f"task: search result | query: {query}")

    def embed_document(self, title: str, text: str) -> Vector:
        # 題名は、専用の欄（title:）に入れるより本文の先頭に置くほうが、記事をよく見つけられた
        with self._articles:
            return self._embed(f"title: none | text: {title}\n{text}")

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
        vector: Vector = vectors[0, :DIMENSIONS]
        return vector / np.linalg.norm(vector)


def get_embedder(request: Request) -> Embedder:
    embedder: Embedder = request.app.state.embedder
    return embedder


EmbedderDep = Annotated[Embedder, Depends(get_embedder)]
