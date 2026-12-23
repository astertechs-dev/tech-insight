"use client";

import { useQuery } from "@tanstack/react-query";
import { articlesQuery } from "@/lib/api/queries";
import type { ArticlePage } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import type { Conditions } from "@/lib/conditions";
import { Answer } from "../answer";
import { PageTitle } from "../page-title";
import { ArticleRow } from "./article-row";

/** 条件に合う記事を、公開した月ごとに区切って並べる。 */
export function ArticleList({ conditions }: { conditions: Conditions }) {
  const query = useQuery(articlesQuery(conditions));
  const name = conditions.sort === "newest" ? "新しい記事" : "古い記事";

  return (
    <section className="@container">
      <PageTitle name={conditions.page > 1 ? `${name}（${conditions.page} ページ目）` : name} />
      <h1 className="text-head">{name}</h1>
      <Answer query={query}>
        {(data) => (
          <>
            <p role="status" className="mt-1 text-ui text-ink-faint">
              {data ? describe(data, conditions) : "記事を読み込んでいます…"}
            </p>
            {data && data.items.length > 0 && <Months articles={data.items} />}
          </>
        )}
      </Answer>
    </section>
  );
}

function Months({ articles }: { articles: ArticlePage["items"] }) {
  const months = Map.groupBy(articles, ({ published_at }) => publishedOn(published_at).month);

  return (
    <div className="relative mt-3 before:absolute before:top-6.5 before:bottom-0 before:left-2.25 before:w-0.5 before:bg-line">
      {[...months].map(([month, articles]) => (
        <section key={month}>
          <h2 className="relative pt-4 pb-1.5 pl-9.5 text-ui text-ink-faint before:absolute before:top-5.25 before:left-1.25 before:size-2.75 before:rounded-full before:border-2 before:border-line-strong before:bg-ground">
            {month}
          </h2>
          <ol>
            {articles.map((article) => (
              <ArticleRow key={article.id} article={article} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** 一覧が何を見せているかを伝える。並び順も入れて、並べ替えたことが読み上げでも伝わるようにする。 */
function describe({ items, total, page, per_page }: ArticlePage, { sort }: Conditions): string {
  const order = sort === "newest" ? "新しい順" : "古い順";
  const first = (page - 1) * per_page + 1;
  const [count, from, to] = [total, first, first + items.length - 1].map((n) =>
    n.toLocaleString("ja-JP"),
  );

  if (total === 0) return "記事はまだありません。";
  if (items.length === 0) return "このページに記事はありません。";
  if (items.length === total) return `${count} 件を、${order}に並べています`;
  return `${count} 件のうち、${order}に ${from}〜${to} 件目`;
}
