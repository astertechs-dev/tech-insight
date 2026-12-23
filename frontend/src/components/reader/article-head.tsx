import type { ArticleDetail, ArticleSummary } from "@/lib/api/schema";
import { dateOf } from "@/lib/article";
import { ArticleTitle } from "../article-title";
import { Author } from "../author";
import { CategoryBadge } from "../category";

type ArticleHeadProps = {
  article: Pick<ArticleSummary, "title" | "author" | "category" | "published_at"> &
    // 一覧で分かっていることだけで見せている間は、ない
    Partial<Pick<ArticleDetail, "version" | "updated_at">>;
};

/** 記事の題名と、だれがいつ公開したか。編集してあれば、最後に更新した日も出す。 */
export function ArticleHead({ article }: ArticleHeadProps) {
  return (
    <header className="border-b border-line pb-5">
      <ArticleTitle as="h1" title={article.title} look="page" />
      <p className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-ink-faint">
        <CategoryBadge name={article.category} />
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
          <span className="min-w-0 font-bold text-ink">
            <Author name={article.author} />
          </span>
          <span>
            が{" "}
            <time dateTime={article.published_at} className="tabular-nums">
              {dateOf(article.published_at).date}
            </time>{" "}
            に公開
          </span>
        </span>
        {article.updated_at && article.version! > 1 && (
          <span>
            <time dateTime={article.updated_at} className="tabular-nums">
              {dateOf(article.updated_at).date}
            </time>{" "}
            に更新
          </span>
        )}
      </p>
    </header>
  );
}
