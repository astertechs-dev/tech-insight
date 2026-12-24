# TechInsight

技術記事を書いて、読んで、探せるナレッジベース。解決したいことを文章で書くと、内容の近い記事が見つかる。日本語で尋ねて、英語の記事を探せる。探す言葉が決まっていれば、キーワードでも探せる。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/search-dark.webp">
  <img src="docs/images/search-light.webp" alt="「デプロイ中にサービスを止めたくない」と書いて探すと、カテゴリごとに積まれていた 1 件 1 粒の図が、質問に近い順に並び直す。「近い記事が 25 件あります」という見出しと、いちばん近い記事が出る" width="800">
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

## 試し方

http://localhost:3000 を開いて上から順に試すと、主な機能をひととおり見られる。はじめに入っている記事は、すべて英語である。

1. **文章で探す。** 質問の例にある「[デプロイ中にサービスを止めたくない](http://localhost:3000/?q=デプロイ中にサービスを止めたくない)」を押す。図の粒が質問に近い順に並び直し、近い記事が 25 件見つかる。
2. **合う記事のないことを尋ねる。** 「[今日の夕飯のレシピを教えて](http://localhost:3000/?q=今日の夕飯のレシピを教えて)」には、近い記事は見当たらないと答える。「[Perl の古いコードを読む](http://localhost:3000/?q=Perl%20の古いコードを読む)」のように、合うとは言い切れない記事だけがあるときは、「やや近い記事」と伝える。
3. **キーワードで探す。** 質問の欄に `PostgreSQL` と書き、探し方を「キーワード」に変えて探す。一致した語に、色と下線が付く。
4. **絞り込む。** カテゴリ、著者、公開した年を選ぶ。どの選択肢にも、選ぶと何件になるかが付いている。
5. **読む。** 記事を押すと、一覧の横に全文が開く。← キーと → キーで、前後の記事へ移れる。
6. **書く。** 右上の「記事を書く」を押す。左に Markdown で書くと、右に、読む人からの見え方が出る。公開した記事は、すぐに文章でも探せる。
7. **編集する。** 記事の上の「編集」を押す。シークレットウィンドウでも同じ記事を編集し、同じ行を違う内容に直して順に保存すると、ほかの人の変更とぶつかったときの動きも試せる。
8. **削除する。** 記事の横の列の、いちばん下にある「この記事を削除」を押す。

## 全体の構成

`docker compose up` で、次の 5 つのサービスが動く。

```mermaid
flowchart LR
    browser["ブラウザー"] --> web["web<br>画面"]
    web --> api["api<br>API と意味検索"]
    api --> db[("db<br>記事とベクトル")]
    migrate["migrate<br>表の形を最新にして、終わる"] --> db
    import["import<br>まだない記事を CSV から入れて、終わる"] --> db
```

| 場所         | 使っているもの                                                   |
| ------------ | ---------------------------------------------------------------- |
| 画面         | Next.js 16、React 19、TypeScript、Tailwind CSS 4、TanStack Query |
| API          | Python 3.14、FastAPI、SQLAlchemy、Alembic                        |
| データベース | PostgreSQL 18、pgvector、pg_trgm                                 |
| 意味検索     | EmbeddingGemma 2、ONNX Runtime（CPU だけで動く）                 |
| テスト       | pytest、Vitest、Playwright、axe                                  |

```text
backend/           API と意味検索
  src/techinsight/ 記事、検索、ベクトル、取り込み、測定のように、機能ごとに分ける
  migrations/      表の形を変える手順
  tests/           本物の PostgreSQL を使うテスト
frontend/          画面
  src/app/         URL ごとの画面
  src/components/  画面を組み立てる部品
  src/lib/         部品に依存しない処理
  e2e/             本物のブラウザーを使うテスト
data/              はじめに取り込む記事
docs/              設計書と、選んだ理由の記録
scripts/           CI で使うスクリプト
```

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

## 設計書

- [DB 設計](docs/database.md): 表、索引、ベクトル、CSV の取り込み
- [API 設計](docs/api.md): 操作の一覧、受け取るものと返すもの、エラー、応答時間
- [画面の設計](docs/frontend.md): 見た目の決まり、それぞれの画面、データの受け取り方
- 設計の記録: 選んだものと、その理由
  - [1. 意味検索に使うモデル](docs/adr/0001-embedding-model.md)
  - [2. 「近い記事」の決め方](docs/adr/0002-near-articles.md)
  - [3. ベクトルの索引を作らない理由](docs/adr/0003-no-vector-index.md)
