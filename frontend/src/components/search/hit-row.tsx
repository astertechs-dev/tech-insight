import type { ReactNode } from "react";
import type { KeywordHit, SemanticHit } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import { ArticleTitle } from "../article-title";
import { Author } from "../author";
import { CategoryTag } from "../category";
import { Marked } from "../marked";

type HitRowProps = {
  hit: SemanticHit | KeywordHit;
  /** 文字を大きくして、本文の一部も見せる */
  large?: boolean;
  /** 右の空きに置くもの。空きの幅は `--lane` で決める */
  children?: ReactNode;
};

/** 探して見つかった記事の 1 件。一致した語が分かっていれば、題名と、その前後の本文で目立たせる。 */
export function HitRow({ hit, large, children }: HitRowProps) {
  const { article, same_content } = hit;
  const matched = "highlight" in hit;
  const { title, excerpt } = matched ? hit.highlight : article;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_var(--lane,0)] px-4.5">
      <div className={`pr-6 ${large ? "py-5.5" : "py-3.5"}`}>
        <ArticleTitle as="h3" title={title} look={large ? "first" : "row"} />
        {(large || matched) && (
          // 途中で切ると、狭い画面では、一致した語が隠れてしまう
          <p className={`mt-1.5 max-w-152 text-ink-faint ${matched ? "" : "line-clamp-2"}`}>
            <Marked text={excerpt} />
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-data text-ink-faint">
          <span className="flex min-w-0">
            <CategoryTag name={article.category} />
          </span>
          <Author name={article.author} />
          <time dateTime={article.published_at} className="tabular-nums">
            {publishedOn(article.published_at).date}
          </time>
          {same_content > 0 && (
            <span>同じ内容の記事が、ほかに {same_content.toLocaleString("ja-JP")} 件</span>
          )}
        </div>
      </div>
      <div className="relative">{children}</div>
    </li>
  );
}
