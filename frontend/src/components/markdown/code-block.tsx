import { type ComponentProps, lazy, Suspense } from "react";
import { CopyButton } from "../copy-button";

/** コードのある記事を開いたときにだけ読み込む。読み込めなくても、色が付かないだけで、コードは読める。 */
const HighlightedCode = lazy(() =>
  import("./highlighted-code").catch(() => ({
    default: ({ code }: { code: string }) => code,
  })),
);

type CodeBlockProps = ComponentProps<"pre"> & {
  code: string;
  language?: string;
  file?: string;
};

/** コードを、暗い面に置いて見せる。長い行は折り返さず、横に送って読む。 */
export function CodeBlock({ code, language, file, ...props }: CodeBlockProps) {
  const name = file || language;

  return (
    <div
      lang="ja"
      className="overflow-hidden rounded-card border border-line bg-code-ground text-code-ink"
    >
      <div className="flex min-h-10 items-center justify-between gap-3 border-b border-code-line bg-code-bar pr-1 pl-4 text-data text-code-muted">
        <span className="min-w-0 py-2 wrap-anywhere">{name}</span>
        <CopyButton
          what="コード"
          text={() => code}
          className="px-3 hover:bg-code-hover hover:text-code-ink"
        >
          コピー
        </CopyButton>
      </div>
      <pre
        {...props}
        role="group"
        aria-label={name ? `コード（${name}）` : "コード"}
        tabIndex={0} // マウスがなくても、横に送れるようにする
        className="overflow-x-auto scroll-hint-code-ground px-4 pt-3.5 pb-4 font-mono text-code -outline-offset-2"
      >
        <code>
          {language ? (
            <Suspense fallback={code}>
              <HighlightedCode code={code} language={language} />
            </Suspense>
          ) : (
            code
          )}
        </code>
      </pre>
    </div>
  );
}
