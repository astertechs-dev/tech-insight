import type { ReactNode } from "react";
import type { SemanticHit } from "@/lib/api/schema";
import { publishedOn, splitTitle } from "@/lib/article";
import { Author } from "../author";
import { CategoryTag } from "../category";

type RankedRowProps = {
  hit: SemanticHit;
  /** 文字を大きくして、書き出しも見せる */
  large?: boolean;
  /** 右の空きに置くもの。空きの幅は `--lane` で決める */
  children?: ReactNode;
};

/** 質問に近い順に並べた記事の 1 件。 */
export function RankedRow({ hit, large, children }: RankedRowProps) {
  const { article, same_content } = hit;
  const [main, sub] = splitTitle(article.title);

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_var(--lane,0)] px-4.5">
      <div className={`pr-6 ${large ? "py-5.5" : "py-3.5"}`}>
        <h3 className={`wrap-anywhere ${large ? "text-first" : "text-row"}`}>
          {main}
          {sub && (
            <>
              <span className="sr-only">: </span>
              <span
                className={`block text-ink-muted ${large ? "mt-1 text-deck" : "text-body font-normal"}`}
              >
                {sub}
              </span>
            </>
          )}
        </h3>
        {large && <p className="mt-1.5 line-clamp-2 text-ink-faint">{article.excerpt}</p>}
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
