# TechInsight

技術記事を書いて、読んで、探せるナレッジベース。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-dark.webp">
  <img src="docs/images/home-light.webp" alt="カテゴリごとの件数と、著者や公開した年で絞り込むボタンの下に、新しい記事が、公開した月ごとに区切って並んでいる。記事の左にカテゴリの色の粒が、右にカテゴリ、著者、公開した日がある" width="800">
</picture>

## 起動のしかた

[Docker](https://docs.docker.com/get-started/get-docker/) 25 以降（Compose 付き）があれば動く。動いている間は、合わせて 1 GB ほどのメモリを使う。

```sh
docker compose up
```

データベースの用意、マイグレーション、記事 1,000 件の取り込み、API、画面の順に起動する。終わったら http://localhost:3000 を開く。API の説明は http://localhost:8000/docs にある。

最初の 1 回だけ、意味検索に使うモデル（約 210 MB）も取得する。モデルは API の中で動くので、API キーは要らず、記事や質問を外部へ送ることもない。

止めるには `Ctrl+C` を押す。データも消して最初からやり直すときは、`docker compose down --volumes` を使う。

ポートやデータベースのパスワードを変えるときは、[.env.example](.env.example) を `.env` に写して書き換える。

## 開発

Docker のほかに、[uv](https://docs.astral.sh/uv/) と Node.js 26 を使う。

```sh
make setup       # 依存パッケージとモデルを入れる
make check       # 静的検査とテストをすべて実行する
make ci-compose  # 空の状態から全サービスを起動し、検索の正確さ、画面、応答時間を確かめる
make evaluate    # 起動中の環境で、意味検索の正確さを測る
make benchmark   # 記事が 1 万件ある環境を別に作り、応答時間を測る
make types       # API を変えたあとに、画面で使う型を作り直す
```

PR を出すと、同じ検査が [CI](.github/workflows/ci.yml) でも動く。

ほかのコマンドは `make` だけで一覧できる。Issue からマージまでの進め方は [CONTRIBUTING.md](CONTRIBUTING.md) にまとめている。

## 設計

- [DB 設計](docs/database.md): 表、索引、CSV の取り込み
- [API 設計](docs/api.md): 使い方と、決まりごと
- [画面の設計](docs/frontend.md): 見た目の決まりと、データの受け取り方
- 設計の記録: 選んだものと、その理由
  - [1. 意味検索に使うモデル](docs/adr/0001-embedding-model.md)
  - [2. 「近い記事」の決め方](docs/adr/0002-near-articles.md)
  - [3. ベクトルの索引を作らない理由](docs/adr/0003-no-vector-index.md)
