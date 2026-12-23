.DEFAULT_GOAL := help

.PHONY: help
help: ## コマンドの一覧を表示する
	@awk -F ':.*## ' '/^[a-z-]+:.*## / { printf "  make %-16s%s\n", $$1, $$2 }' $(MAKEFILE_LIST)

.PHONY: up
up: ## 全サービスを作り直して起動し、準備ができるまで待つ
	docker compose up --build --wait

.PHONY: down
down: ## 全サービスを止める（記事は残る）
	docker compose down

# 意味検索に使うモデルを、API のイメージから取り出す。取得する版は backend/Dockerfile で決める
backend/model: backend/Dockerfile
	docker build --target model --output $@ backend
	touch $@

.PHONY: setup
setup: backend/model ## 手元で検査とテストをするための準備をする
	cd backend && uv sync --locked
	cd frontend && npm ci

.PHONY: check
check: check-backend check-frontend ## 静的検査とテストをすべて実行する

.PHONY: check-backend
check-backend: backend/model ## API の静的検査とテスト（Docker が要る）
	cd backend && uv run ruff format --check .
	cd backend && uv run ruff check .
	cd backend && uv run mypy
	cd backend && uv run pytest

.PHONY: check-frontend
check-frontend: ## 画面の静的検査とテスト
	cd frontend && npm run format:check
	cd frontend && npm run lint
	cd frontend && npm run typecheck
	cd frontend && npm run types:check
	cd frontend && npm test

.PHONY: ci-backend
ci-backend: ## CI の backend と同じ検査をする
	cd backend && uv sync --locked
	$(MAKE) check-backend

.PHONY: ci-frontend
ci-frontend: ## CI の frontend と同じ検査をする
	cd frontend && npm ci
	$(MAKE) check-frontend

.PHONY: ci-compose
ci-compose: ## CI の compose と同じく、まっさらな状態から起動して、検索の正確さ、画面、応答時間を確かめる
	./scripts/ci-compose.sh

.PHONY: evaluate
evaluate: ## 起動中の環境で、意味検索の正確さを測る
	docker compose exec -T api techinsight evaluate

.PHONY: benchmark
benchmark: ## 記事が 1 万件ある環境を別に作り、応答時間を測る
	./scripts/ci-compose.sh benchmark

.PHONY: types
types: ## API の定義と、画面で使う型を作り直す（API を変えたとき）
	cd backend && uv run techinsight openapi > ../docs/openapi.json
	cd frontend && npm run types

.PHONY: format
format: ## コードの書き方をそろえる
	cd backend && uv run ruff check --fix . && uv run ruff format .
	cd frontend && npm run format
