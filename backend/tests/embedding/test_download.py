"""モデルを取得できなかったときの動きを、配布元の代わりになる手元のサーバーで確かめる。"""

from collections.abc import Iterator
from hashlib import sha256
from pathlib import Path
from socketserver import StreamRequestHandler, TCPServer
from threading import Thread

import pytest

from techinsight.embedding import download as target
from techinsight.embedding.download import TIMES, download

MODEL = b"model" * 1000
SHA256 = sha256(MODEL).hexdigest()

HEADERS = f"HTTP/1.0 200 OK\r\nContent-Length: {len(MODEL)}\r\n\r\n".encode()
INTACT = HEADERS + MODEL
BROKEN = HEADERS + b"x" * len(MODEL)
CUT_OFF = HEADERS + MODEL[:100]
NOT_HTTP = b"?"
SILENCE = b""


class Source(TCPServer):
    """answers に入れたものを、頼まれた順に返す。"""

    def __init__(self) -> None:
        super().__init__(("127.0.0.1", 0), _Handler)
        self.url = f"http://127.0.0.1:{self.server_address[1]}/model.onnx"
        self.answers: list[bytes] = []


class _Handler(StreamRequestHandler):
    server: Source

    def handle(self) -> None:
        while self.rfile.readline().strip():
            pass  # 頼まれた内容は、読むだけで使わない
        answer = self.server.answers.pop(0)
        if answer == SILENCE:
            self.rfile.read(1)  # 相手が待つのをやめるまで、何も返さない
        self.wfile.write(answer)


@pytest.fixture
def source(monkeypatch: pytest.MonkeyPatch) -> Iterator[Source]:
    monkeypatch.setattr(target, "WAIT", 0)
    monkeypatch.setattr(target, "TIMEOUT", 0.5)
    with Source() as server:
        thread = Thread(target=server.serve_forever, args=(0.01,))
        thread.start()
        yield server
        server.shutdown()
        thread.join()


def test_model_is_downloaded_again_until_it_arrives_intact(source: Source, tmp_path: Path) -> None:
    source.answers = [SILENCE, NOT_HTTP, BROKEN, CUT_OFF, INTACT]

    download(source.url, tmp_path / "model.onnx", SHA256)

    assert (tmp_path / "model.onnx").read_bytes() == MODEL


def test_url_and_cause_are_told_when_giving_up(source: Source, tmp_path: Path) -> None:
    source.answers = [BROKEN] * TIMES

    with pytest.raises(SystemExit, match=f"{source.url}.*届いた中身が、取得したいものと違う"):
        download(source.url, tmp_path / "model.onnx", SHA256)

    assert source.answers == []


def test_model_that_is_already_there_is_not_downloaded(source: Source, tmp_path: Path) -> None:
    (tmp_path / "model.onnx").write_bytes(MODEL)
    source.answers = [INTACT]

    download(source.url, tmp_path / "model.onnx", SHA256)

    assert source.answers == [INTACT]


def test_old_version_of_the_model_is_replaced(source: Source, tmp_path: Path) -> None:
    (tmp_path / "model.onnx").write_bytes(b"old")
    source.answers = [INTACT]

    download(source.url, tmp_path / "model.onnx", SHA256)

    assert (tmp_path / "model.onnx").read_bytes() == MODEL
