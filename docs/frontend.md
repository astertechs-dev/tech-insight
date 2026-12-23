# 画面の設計

Next.js（App Router）と TypeScript で作る。対応するブラウザーは、[Next.js の既定](https://nextjs.org/docs/architecture/supported-browsers)に合わせる。

## 見た目の決まり

色、書体、文字の大きさ、角の丸みは、[globals.css](../frontend/src/app/globals.css) の `@theme` だけで決める。Tailwind にはじめからある色と大きさは消してある。ここにないものをクラスに書くと、`make check` が失敗する。

- **色は役割の名前で呼ぶ。** `bg-panel` や `text-ink-muted` と書く。明るい配色と暗い配色の値は、1 行に並べて決める。
- **いちばん押してほしいボタンは、色ではなく濃さで目立たせる。** 色は、記事のカテゴリを見分けるために使う。記事 1 件を、カテゴリの色の丸い粒で表す。
- **文字の大きさは、行の高さ、字間、太さと組にする。** `text-verdict` と書くだけで、4 つがそろう。
- **押せるものの高さは `min-h-control` にそろえる。** 指で押す画面では、36px から 44px に変わる。
- **書体は LINE Seed JP にする。** 画面と一緒に配るので、外部のサーバーには問い合わせない。書体は細かく分かれていて、ブラウザーは、表示する文字の入ったファイルだけを取得する。

配色は、OS の設定に合わせる。右上のボタンで選んだときは Cookie に残し、次からは、サーバーが最初からその配色で返す。

## 条件と URL

並べ替えやページの番号は URL に持つ。再読み込みをしても、URL を人に渡しても、「戻る」を押しても、同じ一覧になる。条件と URL の対応は、[conditions.ts](../frontend/src/lib/conditions.ts) だけで決める。

条件を変える操作は、行き先の URL を持つリンク（[SwitchLink](../frontend/src/components/switch-link.tsx)）にする。押すと、画面を開き直さずに URL と一覧だけを変える。リンクなので、新しいタブでも開けるし、JavaScript が動く前に押しても働く。次の一覧が届くまでは、今の一覧を薄くして残す。

## データの受け取り方

```mermaid
flowchart LR
    browser["ブラウザー"] -- "1. 画面を開く" --> web["画面のサーバー"]
    web -- "2. 最初のデータを取得する" --> api["API"]
    browser -. "3. そのあとの操作（/api/*）" .-> web
    web -. "4. そのまま渡す" .-> api
```

- **最初のデータは、画面のサーバーが取得する。** 記事の入った HTML を返すので、JavaScript が動く前から読める。3 秒待っても届かなければ、枠だけを先に返して、続きをブラウザーに任せる。
- **そのあとは、ブラウザーが取得する。** 画面のサーバーが `/api/*` で受けて、API に渡す。ブラウザーから見ると呼び先は 1 つなので、別の場所からの呼び出しを許す設定（CORS）は要らない。
- **どちらも、同じ関数で呼ぶ。** 型は [API の定義](openapi.json)から作る。API と画面が食い違うと、型の検査で失敗する。

## 失敗したとき

API が返した理由（`title` と `detail`）を、そのまま画面に出す。API から返事がないときは、画面の側で決めた理由を出す。「もう一度試す」を押すと、開き直さずに続けられる。

どの画面でも同じ伝え方になるように、受け取ったものは [Answer](../frontend/src/components/answer.tsx) を通して見せる。試している間も理由は消さない。受け取れたら、キーボードで操作している人の現在地を、押したボタンから受け取ったものへ移す。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/failure-dark.webp">
  <img src="images/failure-light.webp" alt="「API から返事がありません」という見出しの下に、少し待ってから試すように書かれている。右に「もう一度試す」ボタンがある" width="800">
</picture>

## ファイルの置き場所

| 場所                       | 中身                         |
| -------------------------- | ---------------------------- |
| `frontend/src/app/`        | URL ごとの画面               |
| `frontend/src/components/` | 画面を組み立てる部品         |
| `frontend/src/lib/`        | 画面の部品に依存しない処理   |
| `frontend/e2e/`            | 実際のブラウザーで行うテスト |
