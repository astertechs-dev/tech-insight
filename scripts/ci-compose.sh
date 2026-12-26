#!/usr/bin/env bash
# まっさらな状態から全サービスを起動し、意味検索の正確さ、画面、記事が 1 万件のときの応答時間を確かめる。
# `ci-compose.sh benchmark` とすると、画面を飛ばして、早く応答時間を測る。
# 開発に使っているデータとポートには触れないように、別の名前とポートで動かす。
set -euo pipefail
cd "$(dirname "$0")/.."
only=${1:-}

export COMPOSE_PROJECT_NAME=tech-insight-ci
export WEB_PORT=13000 API_PORT=18000
export WEB_ORIGIN=http://localhost:$WEB_PORT API_ORIGIN=http://localhost:$API_PORT

finish() {
  local status=$?
  set +e # 記録を取れなくても、片付けは最後までする
  wait # 裏で進めている準備を途中で止めると、入れかけのパッケージが残る
  if ((status != 0)); then
    docker compose ps --all
    docker compose logs --no-color >artifacts/compose.log
    echo "失敗した。記録は artifacts/ にある"
  fi
  docker compose down --volumes --timeout 5
  exit "$status"
}

prepare_browser() {
  cd frontend
  npm ci
  if [[ -z ${CHROMIUM_PATH:-} ]]; then
    npx playwright install --only-shell chromium
  fi
}

# 前回の記録と、途中で止めたときの残りを片付ける
rm -rf artifacts
mkdir artifacts
docker compose down --volumes
trap finish EXIT

docker compose up --build --wait

if [[ $only != benchmark ]]; then
  prepare_browser & # 正確さを測っている間に済ませる
fi
docker compose exec -T api techinsight evaluate
if [[ $only != benchmark ]]; then
  wait $!
  (cd frontend && npx playwright test)
fi

# 記事を増やすと元に戻せないので、最後に測る
docker compose exec -T db psql -q -U techinsight <scripts/ten-thousand-articles.sql
docker compose exec -T api techinsight benchmark

# 途中で落ちても、自動で起動し直すので、ここまでの確認が通ってしまうことがある
if docker compose ps --quiet | xargs docker inspect --format '{{.RestartCount}} 回 {{.Name}}' | grep -v '^0 '; then
  echo "落ちて、起動し直したサービスがある"
  exit 1
fi
