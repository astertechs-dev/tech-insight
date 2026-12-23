import type { ArticleSummary } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import { ArticleTitle } from "../article-title";
import { Author } from "../author";
import { CategoryBadge } from "../category";

type ArticleHeadProps = {
  article: Pick<ArticleSummary, "title" | "author" | "category" | "published_at">;
  /** 題名に付ける id */
  titleId: string;
};

/** 記事の題名と、だれがいつ公開したか。 */
export function ArticleHead({ article, titleId }: ArticleHeadProps) {
  return (
    <header className="border-b border-line pb-5">
      <ArticleTitle as="h1" id={titleId} title={article.title} look="page" />
      <p className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-ink-faint">
        <CategoryBadge name={article.category} />
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
          <span className="min-w-0 font-bold text-ink">
            <Author name={article.author} />
          </span>
          <span>
            が{" "}
            <time dateTime={article.published_at} className="tabular-nums">
              {publishedOn(article.published_at).date}
            </time>{" "}
            に公開
          </span>
        </span>
      </p>
    </header>
  );
}
