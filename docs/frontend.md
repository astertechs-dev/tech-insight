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

絞り込み、並べ替え、ページの番号は URL に持つ。再読み込みをしても、URL を人に渡しても、「戻る」を押しても、同じ一覧になる。条件と URL の対応は、[conditions.ts](../frontend/src/lib/conditions.ts) だけで決める。

条件を変える操作は、行き先の URL を持つリンク（[SwitchLink](../frontend/src/components/switch-link.tsx)）にする。押すと、画面を開き直さずに URL と一覧だけを変える。リンクなので、新しいタブでも開けるし、JavaScript が動く前に押しても働く。

絞り込みの選択肢には、選ぶと何件になるかを付ける。件数は、一覧と同時に API から受け取る。同じ種類の絞り込みは数に入らないので、「Backend」を選んだままでも、「DevOps」にすると何件になるかが分かる。選んでいるものは並べて見せ、1 つずつ外せるようにする。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/filter-dark.webp">
  <img src="images/filter-light.webp" alt="4 つのカテゴリの件数が横に並び、Backend が選ばれている。その下で著者の一覧が開き、著者ごとの件数が、数字と棒の長さで示されている。選んでいる Backend と 2025 年には、外すための印が付いている" width="800">
</picture>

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

## 待っているときと、失敗したとき

どの画面でも同じ伝え方になるように、受け取ったものは [Answer](../frontend/src/components/answer.tsx) を通して見せる。

- **次のものを待つ間は、前のものを薄くして残す。** 説明の文も、届くまでは、見せているものに合わせておく。
- **失敗したら、理由と次にすることを伝える。** API が返した理由（`title` と `detail`）を、そのまま出す。API から返事がないときは、画面の側で決めた理由を出す。
- **「もう一度試す」を押すと、開き直さずに続けられる。** 試している間も理由は消さない。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/failure-dark.webp">
  <img src="images/failure-light.webp" alt="「API から返事がありません」という見出しの下に、少し待ってから試すように書かれている。右に「もう一度試す」ボタンがある" width="800">
</picture>

## キーボードでの操作

すべての操作を、キーボードだけでできるようにする。

絞り込みを外したときや、「もう一度試す」で受け取れたときは、押したものが画面から消える。何もしないと、現在地はページ全体に戻り、どこを操作していたのかが分からなくなる。消えることのある部品には [useKeepPlace](../frontend/src/components/keep-place.ts) を付けて、現在地をすぐ外側に残す。

## ファイルの置き場所

| 場所                       | 中身                         |
| -------------------------- | ---------------------------- |
| `frontend/src/app/`        | URL ごとの画面               |
| `frontend/src/components/` | 画面を組み立てる部品         |
| `frontend/src/lib/`        | 画面の部品に依存しない処理   |
| `frontend/e2e/`            | 実際のブラウザーで行うテスト |
