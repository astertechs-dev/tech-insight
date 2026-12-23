# 意味検索に使うモデル。取得する版を決め、中身が違っていればここで止まる
FROM scratch AS model
ARG SOURCE=https://huggingface.co/onnx-community/embeddinggemma-2-ONNX/resolve/daa72c51243991dfcaf9f9137d2c573d8f7790c0
ADD --chmod=644 --checksum=sha256:4d777ef5bdc1aa36227abdfb77c3e49e7b9c892d16e1b6bda41c393504828be4 $SOURCE/tokenizer.json /
ADD --chmod=644 --checksum=sha256:f9eeba97acddf139b8ee2ddf04bc30dceafa88de93fadf74d7644e0d61a477a9 $SOURCE/onnx/model_q4.onnx /
ADD --chmod=644 --checksum=sha256:c3975f2d1ab7a1878ae31a7d7a9b7804a827aff3800b60dfceafce21cac3df49 $SOURCE/onnx/model_q4.onnx_data /

# 依存パッケージと API を、1 つの仮想環境に入れる
FROM python:3.14-slim AS build
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN pip install --no-cache-dir 'uv~=0.11.0'

# コードより変わりにくい依存パッケージを先に入れ、作り直す範囲を小さくする
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

# 動かすのに要るものだけを残す
FROM python:3.14-slim
WORKDIR /app
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1
RUN useradd --system --no-create-home app

COPY --from=model / ./model
COPY --from=build /app/.venv ./.venv
COPY pyproject.toml ./
COPY migrations ./migrations

USER app
EXPOSE 8000
CMD ["uvicorn", "techinsight.asgi:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
