import type { ReactNode } from "react";
import type { ArticleSummary, TextPart } from "@/lib/api/schema";
import { dateOf, languageOf, type MarkedText } from "@/lib/article";
import type { Conditions } from "@/lib/conditions";
import { ArticleFacts, Dot } from "../article-facts";
import { articleLink, ROW_CLASSES } from "../article-link";
import { ArticleTitle } from "../article-title";
import { Marked } from "../marked";

export type ListRowProps = {
  article: ArticleSummary;
  /** 記事を並べたときの条件 */
  conditions: Conditions;
  /** 一覧の横に開いているか */
  opened: boolean;
  /** 見出しの深さ */
  as?: "h2" | "h3" | "h4";
  /** 一致した語を目立たせた題名。省くと、もとの題名を見せる */
  title?: MarkedText;
  /** 一致した語の前後の本文 */
  excerpt?: TextPart[];
  /** 上の見出しと同じなので、主題を読み上げだけで伝えるか */
  topicSpoken?: boolean;
  /** 題名も本文も同じ、ほかの記事の件数 */
  sameContent?: number;
  /** 目で見れば分かるので、読み上げだけで伝えること */
  spoken?: string;
  /** 右の端に置くもの。省くと、カテゴリと日付を置く */
  children?: ReactNode;
};

/** 一覧の 1 件。 */
export function ListRow({
  article,
  conditions,
  opened,
  as = "h3",
  title,
  excerpt,
  topicSpoken,
  sameContent = 0,
  spoken,
  children,
}: ListRowProps) {
  const link = {
    ...articleLink(article.id, conditions),
    "aria-current": opened ? ("true" as const) : undefined,
  };
  return (
    <li
      data-open={opened || undefined}
      className={`${ROW_CLASSES} flex items-center gap-4 px-gutter py-2`}
    >
      <div className="min-w-0 flex-1">
        <ArticleTitle as={as} title={title ?? article.title} subSpoken={topicSpoken} link={link} />
        {excerpt && (
          // 途中で切ると、狭い画面では、一致した語が隠れてしまう
          <p lang={languageOf(excerpt)} className="mt-1 text-data wrap-anywhere text-ink-muted">
            <Marked text={excerpt} />
          </p>
        )}
        {children !== undefined && (
          <ArticleFacts article={article} withoutCategory={topicSpoken}>
            {sameContent > 0 && (
              <>
                <Dot />
                <span className="whitespace-nowrap">
                  同じ内容がほかに {sameContent.toLocaleString("ja-JP")} 件
                </span>
              </>
            )}
            {spoken && <span className="sr-only">{spoken}</span>}
          </ArticleFacts>
        )}
      </div>
      {children === undefined ? (
        // 文字を大きくしても、日付がはみ出さないように、日付の幅（6em まで）より狭くしない
        <div className="max-w-[max(40%,6em)] flex-none text-right text-data text-ink-faint">
          <span className="block truncate">{article.category}</span>
          <time dateTime={article.published_at} className="tabular-nums">
            {dateOf(article.published_at)}
          </time>
        </div>
      ) : (
        children
      )}
    </li>
  );
}
