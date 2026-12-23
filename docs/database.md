# DB 設計

PostgreSQL 18 に、ベクトルを扱う拡張機能（pgvector）を加えて使う。表の形は Alembic のマイグレーションで管理し、起動するたびに `migrate` サービスが最新にする。

## 表

```mermaid
erDiagram
    categories ||--o{ articles : "分類する"
    categories {
        integer id PK
        varchar(50) name UK
    }
    articles {
        bigint id PK
        varchar(200) title
        text content "Markdown で書いた本文"
        text body_text "content から記号を除いた文章"
        varchar(100) author
        integer category_id FK
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }
    imported_rows {
        bigint csv_id PK
        timestamptz imported_at
    }
```

- **カテゴリは別の表にした。** 選択肢が決まっていて、表記の揺れを防ぎたいためである。使われているカテゴリは消せない。
- **著者は文字列のまま持つ。** 今は名前以外の情報がない。ログイン機能を加えるときに、利用者の表へ移す。
- **本文は 2 つの形で持つ。** `content` は書いたままの Markdown で、画面に出すときに使う。`body_text` は記号を除いた文章で、検索と抜粋に使う。`content` を変えると、API が必ず一緒に作り直す。
- **日時はタイムゾーン付きで保存する。** タイムゾーンのない入力は、日本時間とみなす。

## 索引

| 索引                                       | 使う場面                       |
| ------------------------------------------ | ------------------------------ |
| `articles (published_at, id)`              | 一覧を新しい順、古い順に並べる |
| `articles (category_id, published_at, id)` | カテゴリで絞り込んで並べる     |
| `articles (author, published_at, id)`      | 著者で絞り込んで並べる         |

- 一覧は「絞り込んで、公開日時の順に 20 件」という使い方なので、1 つの索引で絞り込みと並べ替えの両方が済む形にした。
- B-tree は逆向きにも読めるので、新しい順と古い順で索引を分けていない。
- 最後に `id` を加えたのは、公開日時が同じ記事の順番が、ページごとに変わらないようにするためである。
- 一覧では、先に索引だけで 1 ページ分の番号を決め、その記事だけ本文を読む。後ろのページを開いても、飛ばす記事を表から読まない。公開した年は、どの索引でも絞り込める。
- カテゴリと著者の両方で絞り込むときは、両方の列を持つ索引がないので、条件に合わない記事も表から読むことがある。1 万件でも約 1 ミリ秒で選べるので、索引は増やしていない。
- 記事を一度に大量に加えた直後は、PostgreSQL の片付け（VACUUM）が自動で行われるまで、どの絞り込みでも表を読む。
- 条件に合う記事の件数は、一覧を開くたびに数える。

自動テスト（`backend/tests/articles/test_listing_plan.py`）では、記事が 1 万件のときに、次の 2 つを確かめている。

- カテゴリと著者の一方までの絞り込みなら、最初のページも最後のページも、索引だけで選べる。
- 両方で絞り込むときも、索引を使って選ぶ（該当が 1,250 件の組み合わせで見ている）。

## CSV の取り込み

起動するたびに、`import` サービスが `data/articles.csv` のうち、まだ取り込んでいない行だけを記事にする。

- **取り込んだ行の番号を `imported_rows` に残す。** 記事を消してもこの記録は残すので、次の起動で復活しない。画面で書き直した内容も、元に戻らない。
- **記事の番号は、CSV の `id` を使わずに新しく振る。** 画面で投稿した記事と、後から CSV に加わる行の番号がぶつからないようにするためである。
- **先にすべての行を確かめる。** 正しくない行があれば、行番号と理由をすべて示して止まる。取り込みは 1 つのトランザクションで行うので、途中までの記事が残ることはない。
- **カテゴリは、CSV にあるものを自動で加える。**

止まったときは、`docker compose logs import` で理由を読める。

```text
articles.csv を取り込めない。記事は 1 件も変えていない。
  4 行目の title: 入力してください
  4 行目の published_at: 2026-01-31T09:00 のような形の日時を入力してください
```

## 表を変えるとき

1. `backend/src/techinsight/` の `models.py` を変える。
2. `backend/migrations/versions/` に、次の番号のマイグレーションを書く。元に戻す手順（`downgrade`）も書く。
3. `make check-backend` を実行する。表の定義とマイグレーションにずれがあれば、テストが失敗する。
