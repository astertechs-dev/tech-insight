import type { Listing } from "@/lib/api/queries";
import type { ArticleSummary } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import { ArticleRow } from "./article-row";

/** 記事を、公開した月ごとに区切って並べる。 */
export function Months({ listing }: { listing: Listing }) {
  return (
    <div className="relative mt-3 before:absolute before:top-6.5 before:bottom-0 before:left-2.25 before:w-0.5 before:bg-line">
      {groupByMonth(listing.items).map(({ month, articles }) => (
        <section key={month}>
          <h3 className="relative pt-4 pb-1.5 pl-9.5 text-ui text-ink-faint before:absolute before:top-5.25 before:left-1.25 before:size-2.75 before:rounded-full before:border-2 before:border-line-strong before:bg-ground">
            {month}
          </h3>
          <ol>
            {articles.map((article) => (
              <ArticleRow key={article.id} article={article} conditions={listing.conditions} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function groupByMonth(articles: ArticleSummary[]) {
  const months = new Map<string, ArticleSummary[]>();
  for (const article of articles) {
    const { month } = publishedOn(article.published_at);
    months.set(month, [...(months.get(month) ?? []), article]);
  }
  return [...months].map(([month, articles]) => ({ month, articles }));
}
