"use client";

import { Square, SquareCheckBig } from "lucide-react";
import type { Table, TableRow } from "mdast";
import { defaultHandlers } from "mdast-util-to-hast";
import { memo } from "react";
import ReactMarkdown, { defaultUrlTransform, type ExtraProps, type Options } from "react-markdown";
import rehypeSlug from "rehype-slug";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { languageOf } from "@/lib/article";
import { ID_PREFIX, jump } from "@/lib/jump";
import { CodeBlock } from "./code-block";
import { addContents } from "./contents";
import { startHeadingsFromH2 } from "./headings";
import { markLines } from "./lines";

/** 部品の呼び名は、本文が英語でも日本語なので、本文とは別に `lang` を付ける。 */
const optionsFor = (language: string): Options => ({
  // 改行は、そのまま改行として見せる。Qiita や Zenn と同じ
  remarkPlugins: [remarkGfm, remarkBreaks, startHeadingsFromH2],
  // 「[準備](#準備)」のように、本文の中の見出しへ移れるようにする。GitHub と同じ
  rehypePlugins: [[rehypeSlug, { prefix: ID_PREFIX }], addContents, markLines],
  urlTransform: (url) =>
    url.startsWith("#") && !url.startsWith(`#${ID_PREFIX}`)
      ? `#${ID_PREFIX}${url.slice(1)}`
      : defaultUrlTransform(url),
  remarkRehypeOptions: {
    footnoteLabel: "脚注",
    footnoteLabelProperties: { lang: "ja" }, // はじめの設定では、見出しが目に見えない
    // 同じ脚注を 2 か所以上に付けると、戻るリンクも同じ数だけ並ぶ
    footnoteBackLabel: (index, nth) =>
      `脚注 ${index + 1} の付いたところ${nth > 1 ? `（${nth} か所目）` : ""}に戻る`,
    handlers: {
      // セルの足りない行を、空のセルで埋めない。列も行も多い表では、セルが何百万にもなるため
      tableRow: (state, row: TableRow, parent) => {
        const table = parent as Table;
        const align = table.align?.slice(0, row.children.length);
        return defaultHandlers.tableRow(state, row, { ...table, align });
      },
    },
  },
  components: {
    nav: ({ children }) => (
      <nav aria-label="目次" lang="ja">
        <p aria-hidden>目次</p>
        <ol lang={language}>{children}</ol>
      </nav>
    ),
    pre: ({ node, ...props }) => <CodeBlock {...props} {...readCode(node)} />,
    table: ({ children }) => (
      // 画面より広い表は、表だけを横に送って読む
      <div
        role="group"
        aria-label="表"
        lang="ja"
        tabIndex={0}
        className="overflow-x-auto scroll-hint-ground"
      >
        <table lang={language}>{children}</table>
      </div>
    ),
    a: ({ node, ...props }) => (
      <a {...props} lang={node && "dataFootnoteBackref" in node.properties ? "ja" : undefined} />
    ),
    // やることの一覧の印。押せないチェックボックスは、薄くて見えにくい
    input: ({ checked }) =>
      checked ? (
        <SquareCheckBig size="1.1em" role="img" aria-label="済み" lang="ja" />
      ) : (
        <Square size="1.1em" role="img" aria-label="未完了" lang="ja" />
      ),
  },
});
const OPTIONS = { ja: optionsFor("ja"), en: optionsFor("en") };

/**
 * Markdown の文章を見せる。見た目は `app/prose.css` で決める。
 *
 * 本文に書かれた HTML は、動かさずに文字として見せる。`javascript:` で始まるリンクは、行き先を外す。
 */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const language = languageOf(text);
  return (
    <div lang={language} className="prose" onClick={jump}>
      <ReactMarkdown {...OPTIONS[language]}>{text}</ReactMarkdown>
    </div>
  );
});

/** 「```ts:src/app.ts」のように、言語の後ろにファイル名も書ける。Qiita や Zenn と同じ書き方。 */
function readCode(pre: ExtraProps["node"]) {
  const code = pre?.children[0];
  if (code?.type !== "element") return { code: "" };

  const [text] = code.children;
  const [, language, file] =
    /^language-([^:]*):?(.*)$/.exec(String(code.properties.className)) ?? [];
  return {
    code: text?.type === "text" ? text.value.replace(/\n$/, "") : "",
    language,
    file,
  };
}
