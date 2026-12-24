import type { ReactNode } from "react";
import type { KeywordHit, SemanticHit } from "@/lib/api/schema";
import { languageOf } from "@/lib/article";
import type { Conditions } from "@/lib/conditions";
import { ArticleFacts } from "../article-facts";
import { ROW_CLASSES, useArticleLink } from "../article-link";
import { ArticleTitle } from "../article-title";
import { Marked } from "../marked";

type HitRowProps = {
  hit: SemanticHit | KeywordHit;
  /** 探したときの条件 */
  conditions: Conditions;
  /** 文字を大きくして、本文の一部も見せる */
  large?: boolean;
  /** 目で見れば分かるので、読み上げだけで伝えること */
  spoken?: string;
  /** 右の空きに置くもの。空きの幅は、広い画面では `--lane` で決める */
  children?: ReactNode;
};

/** 探して見つかった記事の 1 件。一致した語が分かっていれば、題名と、その前後の本文で目立たせる。 */
export function HitRow({ hit, conditions, large, spoken, children }: HitRowProps) {
  const { article, same_content } = hit;
  const { open, link } = useArticleLink(article.id, conditions);
  const matched = "highlight" in hit;
  const { title, excerpt } = matched ? hit.highlight : article;

  return (
    <li
      data-open={open}
      className={`${ROW_CLASSES} px-4.5 ${children ? "grid grid-cols-[minmax(0,1fr)_2.5rem] gap-2 @lg:grid-cols-[minmax(0,1fr)_var(--lane)] @lg:gap-6" : ""}`}
    >
      <div className={large ? "py-5.5" : "py-3.5"}>
        <ArticleTitle as="h3" title={title} look={large ? "first" : "row"} link={link} />
        {(large || matched) && (
          // 途中で切ると、狭い画面では、一致した語が隠れてしまう
          <p
            lang={languageOf(excerpt)}
            className={`mt-1.5 max-w-152 text-ink-faint ${matched ? "" : "line-clamp-2"}`}
          >
            <Marked text={excerpt} />
          </p>
        )}
        <ArticleFacts article={article} className="mt-1.5">
          {same_content > 0 && (
            <span>同じ内容の記事が、ほかに {same_content.toLocaleString("ja-JP")} 件</span>
          )}
          {spoken && <span className="sr-only">{spoken}</span>}
        </ArticleFacts>
      </div>
      {children && <div className="relative">{children}</div>}
    </li>
  );
}
