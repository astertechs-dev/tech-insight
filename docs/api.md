# API 設計

JSON でやり取りする REST API である。起動すると、http://localhost:8000/docs で項目の詳しい説明を読み、その場で試せる。機械が読む定義は [openapi.json](openapi.json) にある。

## 一覧

| 操作                           | 内容                       | 成功したとき              |
| ------------------------------ | -------------------------- | ------------------------- |
| `GET /api/v1/articles`         | 一覧。絞り込み、並べ替え   | 200                       |
| `POST /api/v1/articles`        | 投稿                       | 201 と、`Location` に URL |
| `GET /api/v1/articles/{id}`    | 1 件の全文                 | 200                       |
| `PUT /api/v1/articles/{id}`    | 書き換え                   | 200                       |
| `DELETE /api/v1/articles/{id}` | 削除                       | 204                       |
| `GET /api/v1/articles/facets`  | 絞り込みの選択肢と件数     | 200                       |
| `GET /healthz`                 | API が動いているか         | 200                       |
| `GET /readyz`                  | データベースを使える状態か | 200。使えなければ 503     |

- **日時**は ISO 8601 で書く。タイムゾーンのない入力は、日本時間とみなす。応答は必ず UTC で返す。
- **カテゴリ**は、番号ではなく名前で指定する。URL を見るだけで、何で絞り込んだかが分かる。
- **知らない名前の項目**は無視せず、間違いとして返す。書き間違いに気づけるようにするためである。

## 記事を探す

```sh
curl 'http://localhost:8000/api/v1/articles?category=Backend&author=Sato&sort=oldest&page=2'
```

| パラメーター         | 意味                                                | 省略したとき |
| -------------------- | --------------------------------------------------- | ------------ |
| `category`、`author` | 名前が一致する記事に絞り込む                        | 絞り込まない |
| `sort`               | `newest`（公開日時の新しい順）か `oldest`（古い順） | `newest`     |
| `page`、`per_page`   | 何ページ目か、1 ページに何件か（100 件まで）        | 1、20        |

一覧には全文ではなく、本文の始めの 200 文字を `excerpt` として入れる。`total` は、条件に合う記事の全部の件数である。最後より後ろのページは、エラーではなく空の一覧になる。

`facets` は、カテゴリと著者の選択肢ごとの件数を返す。同じ種類の絞り込みは数に入れない。「Backend」を選んでいるときの「Frontend」の件数は、Frontend に切り替えたときに出る件数である。

## 書き換えと削除

ほかの人の更新を、気づかずに上書きしないようにする。

1. 記事を取得すると、`version` が付いている。
2. 書き換えるときは、変えない項目も含めたすべてと、その `version` を送る。削除するときは `?version=` で送る。
3. その間にほかの人が書き換えていれば、保存せずに 409 を返す。

```sh
curl -X PUT http://localhost:8000/api/v1/articles/1 \
  -H 'Content-Type: application/json' \
  -d '{"title": "題名", "content": "# 見出し", "author": "Sato", "category": "Backend",
       "published_at": "2026-01-31T09:00", "version": 1}'
```

比べる前に行をロックするので、2 人が同時に送っても、成功するのは 1 人だけである。

## エラー

どのエラーも、[RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html) の形（`application/problem+json`）で返す。`title` と `detail` は、画面にそのまま出せる文章にしてある。

```json
{
  "type": "/problems/invalid-input",
  "title": "入力に間違いがあります",
  "status": 422,
  "detail": "それぞれの項目を直して、もう一度送ってください。",
  "errors": [{ "field": "title", "message": "200 文字以内で入力してください" }]
}
```

| `type`                           | 状態 | いつ返すか                                              |
| -------------------------------- | ---- | ------------------------------------------------------- |
| `/problems/invalid-input`        | 422  | 入力に間違いがある。`errors` に、項目ごとの理由を並べる |
| `/problems/article-not-found`    | 404  | 記事がない                                              |
| `/problems/article-conflict`     | 409  | ほかの人が先に書き換えている                            |
| `/problems/database-unavailable` | 503  | データベースが止まっているか、混み合っている            |
| `/problems/unexpected`           | 500  | 予期しないエラー。`detail` に、ログを探す番号を入れる   |
| `about:blank`                    | 4xx  | URL や操作が間違っている                                |

## ログ

応答には必ず `X-Request-ID` を付ける。同じ番号がログにも残るので、エラーの連絡を受けたときに、その 1 件の記録だけを探せる。

```sh
docker compose logs api | grep 3f9c2a71b0de
```

## API を変えるとき

`make types` を実行すると、`openapi.json` と、画面で使う TypeScript の型を作り直す。忘れると `make check` が失敗するので、API と画面の食い違いに気づける。
