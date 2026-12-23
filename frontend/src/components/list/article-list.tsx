"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { articlesQuery } from "@/lib/api/queries";
import type { ArticlePage, ArticleSummary } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import { type Conditions, toHref } from "@/lib/conditions";
import { Answer } from "../answer";
import { PageTitle } from "../page-title";
import { SwitchLink } from "../switch-link";
import { ArticleRow } from "./article-row";
import { Pagination } from "./pagination";
import { SortSwitch } from "./sort-switch";

/** 条件に合う記事を、公開した月ごとに区切って並べる。 */
export function ArticleList({ conditions }: { conditions: Conditions }) {
  const query = useQuery({
    ...articlesQuery(conditions),
    // 次の一覧が届くまで、今の一覧を残す
    placeholderData: keepPreviousData,
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const name = conditions.sort === "newest" ? "新しい記事" : "古い記事";

  function returnToTop() {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView();
  }

  return (
    <section className="@container">
      <PageTitle name={conditions.page > 1 ? `${name}（${conditions.page} ページ目）` : name} />
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 ref={heading} tabIndex={-1} className="scroll-mt-6 text-head outline-none">
          {name}
        </h1>
        <SortSwitch conditions={conditions} />
      </header>
      <Answer query={query}>
        {(data) => (
          <div
            aria-busy={query.isPlaceholderData}
            className="transition-opacity aria-busy:opacity-60 aria-busy:delay-150"
          >
            <p role="status" className="mt-1 text-ui text-ink-faint">
              {data ? describe(data, conditions) : "記事を読み込んでいます…"}
            </p>
            {data && data.items.length > 0 && (
              <>
                <Months articles={data.items} />
                <Pagination
                  conditions={conditions}
                  lastPage={lastPageOf(data)}
                  onMove={returnToTop}
                />
              </>
            )}
            {data && data.items.length === 0 && data.total > 0 && (
              <SwitchLink
                href={toHref({ ...conditions, page: lastPageOf(data) })}
                onClick={returnToTop}
                className="mt-2 inline-block font-bold underline underline-offset-3"
              >
                最後のページへ
              </SwitchLink>
            )}
          </div>
        )}
      </Answer>
    </section>
  );
}

function Months({ articles }: { articles: ArticleSummary[] }) {
  return (
    <div className="relative mt-3 before:absolute before:top-6.5 before:bottom-0 before:left-2.25 before:w-0.5 before:bg-line">
      {groupByMonth(articles).map(({ month, articles }) => (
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

function groupByMonth(articles: ArticleSummary[]) {
  const months = new Map<string, ArticleSummary[]>();
  for (const article of articles) {
    const { month } = publishedOn(article.published_at);
    months.set(month, [...(months.get(month) ?? []), article]);
  }
  return [...months].map(([month, articles]) => ({ month, articles }));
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

function lastPageOf({ total, per_page }: ArticlePage): number {
  return Math.ceil(total / per_page);
}
