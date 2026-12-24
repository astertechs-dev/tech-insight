import type { ReactNode } from "react";
import type { ArticleSummary } from "@/lib/api/schema";
import { dateOf } from "@/lib/article";
import { Author } from "./author";
import { CategoryTag } from "./category";

type ArticleFactsProps = {
  article: ArticleSummary;
  className?: string;
  /** 続けて並べるもの */
  children?: ReactNode;
};

/** 記事のカテゴリ、著者、公開した日。題名の下に、1 行に並べる。 */
export function ArticleFacts({ article, className = "", children }: ArticleFactsProps) {
  const { category, author, published_at } = article;
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-data text-ink-faint @lg:gap-x-3 ${className}`}
    >
      <span className="flex min-w-0">
        <CategoryTag name={category} />
      </span>
      <Author name={author} />
      <time dateTime={published_at} className="tabular-nums">
        {dateOf(published_at).date}
      </time>
      {children}
    </div>
  );
}
