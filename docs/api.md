# API 設計

JSON でやり取りする REST API である。起動すると、http://localhost:8000/docs で項目の詳しい説明を読み、その場で試せる。機械が読む定義は [openapi.json](openapi.json) にある。

## 操作

| 操作                                    | 内容                       | 成功したとき                    |
| --------------------------------------- | -------------------------- | ------------------------------- |
| `GET /api/v1/articles`                  | 一覧。絞り込み、並べ替え   | 200                             |
| `POST /api/v1/articles`                 | 投稿                       | 201 と、`Location` に記事の URL |
| `GET /api/v1/articles/{id}`             | 1 件の全文                 | 200                             |
| `PUT /api/v1/articles/{id}`             | 書き換え                   | 200                             |
| `DELETE /api/v1/articles/{id}?version=` | 削除                       | 204                             |
| `PUT /api/v1/articles/{id}/restore`     | 消した記事を元に戻す       | 200                             |
| `GET /api/v1/articles/facets`           | 絞り込みの選択肢と件数     | 200                             |
| `GET /api/v1/articles/{id}/related`     | 1 件と内容の近い記事       | 200                             |
| `GET /api/v1/search/keyword`            | 語を含む記事を探す         | 200                             |
| `GET /api/v1/search/semantic`           | 質問に内容の近い記事を探す | 200                             |
| `GET /healthz`                          | API が動いているか         | 200                             |
| `GET /readyz`                           | データベースを使える状態か | 200。使えなければ 503           |

- **日時**は ISO 8601 で書く。タイムゾーンのない入力は、日本時間とみなす。応答は必ず UTC で返す。
- **カテゴリ**は、番号ではなく名前で指定する。URL を見るだけで、何で絞り込んだかが分かる。
- **知らない名前の項目**が、絞り込みや検索の条件か、投稿と書き換えの本文にあれば、無視せず、間違いとして返す。書き間違いに気づけるようにするためである。
- **読むだけの操作**は、1 つの応答を同じ時点の記事から作る（トランザクション分離レベルは REPEATABLE READ）。途中でほかの人が書き込んでも、一覧と件数のような値どうしは食い違わない。

## 一覧

```sh
curl 'http://localhost:8000/api/v1/articles?category=Backend&author=Sato&sort=oldest&page=2'
```

| パラメーター         | 意味                                                | 省略したとき |
| -------------------- | --------------------------------------------------- | ------------ |
| `category`、`author` | 名前が一致する記事に絞り込む                        | 絞り込まない |
| `year`               | その年に公開した記事に絞り込む。日本時間で数える    | 絞り込まない |
| `sort`               | `newest`（公開日時の新しい順）か `oldest`（古い順） | `newest`     |
| `page`、`per_page`   | 何ページ目か、1 ページに何件か（100 件まで）        | 1、20        |

条件を付けずに 1 件だけ受け取ると、次のように返る。長い文章は「…」で省いた。

```sh
curl 'http://localhost:8000/api/v1/articles?per_page=1'
```

```json
{
  "items": [
    {
      "id": 940,
      "title": "Designing GraphQL: Distributed caching strategies for high traffic",
      "excerpt": "In this article, we will focus on designing GraphQL. …",
      "author": "Sato",
      "category": "Backend",
      "published_at": "2025-09-26T21:00:00Z"
    }
  ],
  "total": 1000,
  "page": 1,
  "per_page": 1
}
```

全文ではなく、本文の始めの 200 文字を `excerpt` として返す。`total` は、条件に合う記事の全部の件数である。最後より後ろのページは、エラーではなく空の一覧になる。

`GET /api/v1/articles/facets` は、カテゴリ、著者、公開した年ごとの件数を返す。一覧と同じ絞り込みを付けると、件数に反映する。ただし、同じ種類の絞り込みは数に入れない。「Backend」を選んでいるときの「Frontend」の件数は、Frontend に切り替えたときに一覧に出る件数である。カテゴリのすべてと、選んでいる著者と年は、0 件でも返す。

## 1 件の全文

```sh
curl http://localhost:8000/api/v1/articles/1
```

```json
{
  "id": 1,
  "title": "Implementing PostgreSQL: Database schema design and query optimization",
  "content": "In this article, we will focus on implementing PostgreSQL. …",
  "author": "Ito",
  "category": "Backend",
  "published_at": "2025-09-19T13:00:00Z",
  "created_at": "2026-12-23T03:53:41.396621Z",
  "updated_at": "2026-12-23T03:53:41.396621Z",
  "version": 1
}
```

`content` は、Markdown で書かれたままの本文である。`created_at` は記事をデータベースに入れた日時、`updated_at` は最後に内容を変えた日時を表す。`version` は、[書き換えと削除](#書き換えと削除)に使う。投稿と書き換えの応答も、同じ形である。

## キーワード検索

```sh
curl --get http://localhost:8000/api/v1/search/keyword --data-urlencode 'q=redis caching'
```

`q` を空白で区切り、すべての語を題名か本文に含む記事を探す。語の一部だけでも見つかる。大文字と小文字、全角と半角は区別しない。絞り込みとページの指定は、一覧と同じである。

- 題名にすべての語がある記事を先に、その中では新しい順に並べる。
- 題名も本文も同じ記事は、いちばん新しい 1 件にまとめる。`total` と `facets` の件数も、まとめた後の数である。
- `same_content` は、同じ内容の記事がほかに何件あるかを、絞り込みに関係なく数えたものである。
- `highlight` は、題名と、本文の最初に一致した箇所の前後 120 文字ほどを、一致した部分（`matched` が `true`）とそれ以外に区切ったものである。HTML を返さないので、画面では文字列のまま安全に表示できる。

上の例では、3 件が見つかる。次は、`items` の始めの 1 件である。`article` には、一覧の記事と同じ項目が入る。ここでは、番号と題名のほかを省いた。

```json
{
  "article": {
    "id": 301,
    "title": "Implementing Redis: Distributed caching strategies for high traffic"
  },
  "same_content": 1,
  "highlight": {
    "title": [
      { "text": "Implementing ", "matched": false },
      { "text": "Redis", "matched": true },
      { "text": ": Distributed ", "matched": false },
      { "text": "caching", "matched": true },
      { "text": " strategies for high traffic", "matched": false }
    ],
    "excerpt": [
      { "text": "…", "matched": false },
      { "text": "article, we will focus on implementing ", "matched": false },
      { "text": "Redis", "matched": true },
      { "text": ". We discuss how distributed ", "matched": false },
      { "text": "caching", "matched": true },
      { "text": " strategies for high traffic can", "matched": false },
      { "text": "…", "matched": false }
    ]
  }
}
```

## 意味検索

```sh
curl --get http://localhost:8000/api/v1/search/semantic --data-urlencode 'q=サービスを止めずにリリースしたい'
```

`q` に書いた質問と内容の近い順に、すべての記事を並べる。日本語で尋ねても、英語の記事が見つかる。絞り込みとページの指定は、一覧と同じである。題名も本文も同じ記事は、キーワード検索と同じように 1 件にまとめる。

- `similarity` は、質問との近さである。1 に近いほど近い。
- `near` は、近いと言える記事の件数（`count`）と、その境目（`threshold`）である。`items` を先頭から順に数えて `count` 件までが、近い記事に当たる。決め方は [ADR 2](adr/0002-near-articles.md) に書いた。
- `near.strong` は、近い記事があると言い切れるかどうかである。`false` なら、`count` 件の中にも、質問に合う記事はないかもしれない。画面では「やや近い記事」と呼ぶ。絞り込んでも変わらない。
- 近い記事がなければ、`near` は `{"count": 0, "threshold": null, "strong": false}` になる。このときも、`items` には近い順の一覧が入る。記号や絵文字だけの質問も、近い記事がないものとする。絞り込みのために 0 件になったときは、`threshold` が `null` にならない。
- `facets` は、近い記事だけを数えたものである。
- `distribution` は、絞り込みに合う記事の、近さの分布である。近くない記事も数える。`start` から `step` ずつの区間に分け、カテゴリごとに件数を並べる。絞り込んでも、区間は変わらない。
- `pending` は、ベクトルの計算が終わっていないために、まだ見つけられない記事の件数である。題名も本文も同じ記事は、まとめて 1 件と数える。最初に起動した直後は 0 より大きく、計算が進むと減る。

次の例では、`items` などと、ほかのカテゴリと、`counts` の 8 番目から後ろを省いた。

```json
{
  "near": { "count": 18, "threshold": 0.43, "strong": true },
  "distribution": {
    "start": 0.315,
    "step": 0.005,
    "categories": [{ "name": "DevOps", "counts": [0, 0, 1, 1, 1, 1, 3] }]
  },
  "pending": 0
}
```

## 内容の近い記事

```sh
curl http://localhost:8000/api/v1/articles/1/related
```

ある記事を読んだ人が、次に読む記事を選べるように、2 種類に分けて返す。

- `similar` は、内容の近い記事である。近い順に 5 件まで返す。形は、意味検索の `items` と同じである。近さが 0.67 に届かない記事は入れない（決め方は [ADR 2](adr/0002-near-articles.md)）。
- `same_content` は、題名も本文も同じ記事である。新しい順に 20 件まで返す。全部の件数は `same_content_total` にある。
- `pending` は、意味検索と同じ数え方の、ベクトルの計算が終わっていない記事の件数である。0 でない間は、`similar` に足りない記事があるかもしれない。元の記事の計算が終わっていなければ、`similar` は空になる。

`similarity` は、記事どうしを比べたときのほうが、質問と比べたときより大きい値になる。2 つの操作の値を、同じ基準で比べることはできない。

## 投稿

```sh
curl http://localhost:8000/api/v1/articles \
  -H 'Content-Type: application/json' \
  -d '{"title": "題名", "content": "# 見出し", "author": "Sato", "category": "Backend",
       "published_at": "2026-01-31T09:00"}'
```

| 項目           | 決まり                                                                            |
| -------------- | --------------------------------------------------------------------------------- |
| `title`        | 200 文字まで                                                                      |
| `content`      | Markdown で書く。100,000 文字まで                                                 |
| `author`       | 100 文字まで                                                                      |
| `category`     | 登録されているカテゴリの名前。ない名前を送っても、新しいカテゴリは作らない        |
| `published_at` | 1970 年から 2099 年までの日時。年は、日本時間で数える。省くと、投稿したときになる |

`published_at` のほかは、省略できない。間違いは、すべての項目の理由をまとめて返す。ただし、カテゴリが登録されているかは、データベースに問い合わせるので、ほかの間違いがなくなってから確かめる。登録されているカテゴリは `GET /api/v1/articles/facets` で調べられる。

CSV の取り込みでも、同じ決まりで確かめている。違うのは、公開日時を省けないことと、登録されていないカテゴリを、断らずに加えることである。

### 送り直し

返事が届かないと、記事ができたかどうかが分からない。送り直しても同じ記事が 2 件にならないように、投稿ごとに UUID を作って、`Idempotency-Key` に入れておける。

```sh
curl http://localhost:8000/api/v1/articles \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 8e03978e-40d5-43e8-bc93-6894a57f9324' \
  -d '{"title": "題名", "content": "# 見出し", "author": "Sato", "category": "Backend",
       "published_at": "2026-01-31T09:00"}'
```

- 番号も内容も同じなら、新しく作らずに、前に作った記事を、同じ 201 で返す。その後で書き換えられていれば、今の内容を返す。消されていれば、新しい記事を作る。消した後で元に戻してあれば、その記事を返す。
- 番号が同じでも、内容が違えば、別の投稿とみなして、新しい記事を作る。番号を使い回しても、ほかの投稿でできた記事は返らない。
- `published_at` を省いて投稿したら、送り直すときも省く。前の投稿で記事ができていれば、公開日時はそのときのままになる。
- 番号は省ける。省くと、送るたびに新しい記事ができる。

## 書き換えと削除

ほかの人の更新を、気づかずに上書きしないようにする。

1. 記事を取得すると、`version` が付いている。
2. 書き換えるときは、変えない項目も含めたすべてと、その `version` を送る。削除するときは、`?version=` で送る。
3. その間に記事が更新されていれば、保存も削除もせずに 409 を返す。

```sh
curl -X PUT http://localhost:8000/api/v1/articles/1 \
  -H 'Content-Type: application/json' \
  -d '{"title": "題名", "content": "# 見出し", "author": "Sato", "category": "Backend",
       "published_at": "2026-01-31T09:00", "version": 1}'
```

比べる前に行をロックするので、2 人が同時に送っても、成功するのは 1 人だけである。応答は保存を確定する前に作るので、直後にほかの人が保存した内容が混ざることもない。

### 消した記事を元に戻す

消した記事は、30 日のあいだ、番号を指定して元に戻せる。

```sh
curl -X PUT http://localhost:8000/api/v1/articles/1/restore
```

- 番号も `version` も、消す前と同じになる。応答は、戻した記事の全文である。
- もう戻っていれば、その記事の今の内容を、同じ 200 で返す。返事が届かないときは、そのまま送り直してよい。
- 消している間に同じ投稿が送り直されていると、記事がもう 1 件できている。どちらも残り、その後の送り直しには、後からできたほうを返す。
- 本文のない `POST` は、ほかのサイトのページからでも、ブラウザーが確かめずに送る。知らない間に戻されないように、`PUT` だけを受け付ける。
- 30 日を過ぎた記事は、次にだれかが記事を消したときに、データベースからなくなる。その後は 404 を返す。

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
| `/problems/article-conflict`     | 409  | 読んだ後に、記事が更新されている                        |
| `/problems/database-unavailable` | 503  | データベースが止まっているか、混み合っている            |
| `/problems/unexpected`           | 500  | 予期しないエラー。`detail` に、ログを探す番号を入れる   |
| `about:blank`                    | 4xx  | URL、操作、文字コードのどれかが間違っている             |

## 応答時間

記事が 1 万件のとき、1 人で使うなら、読むだけの操作は、いちばん遅い意味検索でも 0.5 秒以内に終わる。次の表は、2026-12-26 と 27 日に `make benchmark` で測った結果である。1 つの操作を 100 回ずつ頼み、そのうち 95 回が収まる時間を出す。2 vCPU の計算機で 7 回、4 vCPU と 24 スレッドの計算機で 6 回ずつ測ったので、その幅を書いた。2 vCPU の 7 回のうち 6 回は、40 回ずつ頼んだときの値である。CI の計算機は、リポジトリを公開した 27 日から、2 vCPU のものが 4 vCPU のものに変わった。

| 操作                               | 2 vCPU の計算機 | 4 vCPU の計算機（CI） | 24 スレッドの計算機 |
| ---------------------------------- | --------------- | --------------------- | ------------------- |
| 一覧、絞り込み、選択肢、1 件の全文 | 3〜21 ms        | 2〜13 ms              | 5〜19 ms            |
| 内容の近い記事                     | 35〜58 ms       | 23〜42 ms             | 37〜76 ms           |
| キーワード検索                     | 57〜92 ms       | 45〜81 ms             | 58〜123 ms          |
| 意味検索                           | 230〜441 ms     | 123〜209 ms           | 109〜202 ms         |
| 10 人が同時に頼む意味検索          | 1,455〜2,193 ms | 874〜1,549 ms         | 434〜605 ms         |

- キーワード検索は、すべての記事にある語や、索引を使えない 2 文字の語でも測った。
- 意味検索には、質問をベクトルに変える時間も入っている。画面と同じように、100 件ずつ頼んだ。
- 同時に頼むもののほかは、1 つ終わってから次を頼んだ。
- 2 vCPU の計算機は、測るたびに、2 倍ほど速さが違った。24 スレッドの計算機では、ほかの作業も動いていた。
- CI では、100 回のうち 95 回が 0.5 秒以内に終わらなければ失敗とする。10 人が同時に頼むときは、3 秒以内とする。画面のサーバーが答えを待つのは 3 秒までで、間に合わなければ、画面の枠だけを先に返すためである。
- 投稿と書き換えは、本文もベクトルに変える。長い記事では、24 スレッドの計算機で 1.2 秒ほどかかる。2 vCPU の計算機では、2〜6 秒になる計算である（[ADR 1](adr/0001-embedding-model.md)）。消した記事を元に戻すときも、ベクトルが片付けられていれば、同じだけかかる。

## ログ

要求 1 件につき 1 行で、操作、URL、結果、かかった時間を残す。応答には必ず `X-Request-ID` を付け、同じ番号をログのどの行にも付ける。エラーの連絡を受けたときに、その 1 件の記録を、原因の行まで探せる。

```sh
docker compose logs api | grep 3f9c2a71b0de
```

- **`?` の後ろと、SQL に渡した値は残さない。** 検索した語から、その人が何に困っているかが分かってしまうためである。
- **表の制約に反したときだけは、行の内容が残る。** PostgreSQL の説明に含まれるためである。起きないように、保存する前に API で入力を確かめる。
- **`/healthz` と `/readyz` は、失敗したときだけ残す。** `/healthz` は、Docker が 10 秒おきに呼ぶ。残すと、ほかの記録が埋もれてしまう。`/readyz` も、見張りに使うと同じことが起きる。

## API を変えるとき

`make types` を実行すると、`openapi.json` と、画面で使う TypeScript の型を作り直す。忘れると `make check` が失敗するので、API と画面の食い違いに気づける。
