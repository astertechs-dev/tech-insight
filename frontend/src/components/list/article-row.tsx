import type { ArticleSummary } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import { ArticleTitle } from "../article-title";
import { Author } from "../author";
import { CategoryTag, Grain } from "../category";

export function ArticleRow({ article }: { article: ArticleSummary }) {
  return (
    <li className="relative py-2.5 pr-3 pl-9.5 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_7.375rem_7.75rem_2.75rem] @3xl:items-center @3xl:gap-x-3 @3xl:pr-4.5">
      <Grain
        category={article.category}
        className="absolute top-4 left-1 size-3.25 ring-4 ring-ground"
      />
      <ArticleTitle as="h4" title={article.title} />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-data text-ink-faint @3xl:contents">
        <span className="flex min-w-0">
          <CategoryTag name={article.category} />
        </span>
        <Author name={article.author} />
        <time dateTime={article.published_at} className="tabular-nums @3xl:text-right">
          {publishedOn(article.published_at).day}
        </time>
      </div>
    </li>
  );
}
