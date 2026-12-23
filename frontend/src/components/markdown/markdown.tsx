import { Square, SquareCheckBig } from "lucide-react";
import { memo } from "react";
import ReactMarkdown, { type ExtraProps, type Options } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { jump } from "@/lib/jump";
import { CodeBlock } from "./code-block";
import { startHeadingsFromH2 } from "./headings";

const OPTIONS: Options = {
  // 改行は、そのまま改行として見せる。Qiita や Zenn と同じ
  remarkPlugins: [remarkGfm, remarkBreaks, startHeadingsFromH2],
  remarkRehypeOptions: {
    footnoteLabel: "脚注",
    footnoteLabelProperties: {}, // はじめの設定では、見出しが目に見えない
    footnoteBackLabel: (index) => `脚注 ${index + 1} の付いたところに戻る`,
  },
  components: {
    pre: ({ node }) => <CodeBlock {...readCode(node)} />,
    table: ({ children }) => (
      // 画面より広い表は、表だけを横に送って読む
      <div role="group" aria-label="表" tabIndex={0} className="overflow-x-auto scroll-hint">
        <table>{children}</table>
      </div>
    ),
    // やることの一覧の印。押せないチェックボックスは、薄くて見えにくい
    input: ({ checked }) =>
      checked ? (
        <SquareCheckBig size="1.1em" role="img" aria-label="済み" />
      ) : (
        <Square size="1.1em" role="img" aria-label="未完了" />
      ),
  },
};

/**
 * Markdown の文章を見せる。見た目は `app/prose.css` で決める。
 *
 * 本文に書かれた HTML は、動かさずに文字として見せる。`javascript:` で始まるリンクは、行き先を外す。
 */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="prose" onClick={jump}>
      <ReactMarkdown {...OPTIONS}>{text}</ReactMarkdown>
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
