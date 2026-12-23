"""意味検索に使うモデルを取得する。

大きなファイルなので、途中で切れたり、壊れて届いたりすることがある。中身を確かめて、違っていれば取り直す。
モデルはほかのコードとは別に取得しておきたいので、このファイルだけで動くように、標準ライブラリだけを使う。
"""

import hashlib
import shutil
import sys
import time
from http.client import HTTPException
from pathlib import Path
from urllib.request import urlopen

# 取得する版。変えるときの手順は docs/adr/0001 に書いた
SOURCE = (
    "https://huggingface.co/onnx-community/embeddinggemma-2-ONNX/resolve/"
    "daa72c51243991dfcaf9f9137d2c573d8f7790c0"
)
FILES = {  # 名前と SHA-256
    "tokenizer.json": "4d777ef5bdc1aa36227abdfb77c3e49e7b9c892d16e1b6bda41c393504828be4",
    "onnx/model_q4.onnx": "f9eeba97acddf139b8ee2ddf04bc30dceafa88de93fadf74d7644e0d61a477a9",
    "onnx/model_q4.onnx_data": "c3975f2d1ab7a1878ae31a7d7a9b7804a827aff3800b60dfceafce21cac3df49",
}

TIMES = 5  # 取得を試す回数
WAIT = 5.0  # 取り直す前に待つ秒数。回を重ねるごとに、この分だけ長くする
TIMEOUT = 30.0  # 何も届かないまま、この秒数が過ぎたら取り直す


def download(url: str, path: Path, sha256: str) -> None:
    """中身の正しいファイルを path に置く。もう置いてあれば、取得しない。"""
    if path.exists() and _sha256(path) == sha256:
        return

    for tried in range(TIMES):
        time.sleep(tried * WAIT)
        print(f"{url} を取得する", flush=True)
        try:
            with urlopen(url, timeout=TIMEOUT) as response, path.open("wb") as file:  # noqa: S310
                shutil.copyfileobj(response, file)
        except (OSError, HTTPException) as error:
            print(f"取得できなかった: {error}", flush=True)
            continue
        if _sha256(path) == sha256:
            return
        print("届いた中身が、取得したいものと違う", flush=True)

    sys.exit(
        f"{TIMES} 回試したが、{url} を取得できなかった。時間をおいて、もう一度実行してください。"
    )


def _sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    for name, sha256 in FILES.items():
        download(f"{SOURCE}/{name}", directory / Path(name).name, sha256)
