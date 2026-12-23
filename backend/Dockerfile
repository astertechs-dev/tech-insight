# 1 段目: 依存パッケージと API を、1 つの仮想環境に入れる
FROM python:3.14-slim AS build
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN pip install --no-cache-dir 'uv~=0.11.0'

# コードより変わりにくい依存パッケージを先に入れ、作り直す範囲を小さくする
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev --no-editable

# 2 段目: 動かすのに要るものだけを残す
FROM python:3.14-slim
WORKDIR /app
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1
RUN useradd --system --no-create-home app

COPY --from=build /app/.venv ./.venv
COPY pyproject.toml ./
COPY migrations ./migrations

USER app
EXPOSE 8000
CMD ["uvicorn", "--factory", "techinsight.main:create_app", "--host", "0.0.0.0", "--port", "8000"]
