"use client";

import { useRef } from "react";
import { articlesQuery } from "@/lib/api/queries";
import type { ArticlePage, ArticleSummary } from "@/lib/api/schema";
import { publishedOn } from "@/lib/article";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { Answer } from "../answer";
import { CategoryStrip } from "../filters/category-strip";
import { FilterBar } from "../filters/filter-bar";
import { PageTitle } from "../page-title";
import { SwitchLink } from "../switch-link";
import { ArticleRow } from "./article-row";
import { Pagination } from "./pagination";
import { SortSwitch } from "./sort-switch";

/** 条件に合う記事を、公開した月ごとに区切って並べる。 */
export function ArticleList({ conditions }: { conditions: Conditions }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const name = conditions.sort === "newest" ? "新しい記事" : "古い記事";
  const details = chosenFilters(conditions).map(({ name }) => name);
  if (conditions.page > 1) details.push(`${conditions.page} ページ目`);

  function returnToTop() {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView();
  }

  return (
    <section className="@container">
      <PageTitle name={details.length > 0 ? `${name}（${details.join("、")}）` : name} />
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 ref={heading} tabIndex={-1} className="scroll-mt-6 text-head outline-none">
          {name}
        </h1>
        <SortSwitch conditions={conditions} />
      </header>
      <Answer query={articlesQuery(conditions)}>
        {(list) => (
          <>
            {list && (
              <div className="mt-4 grid gap-3">
                <CategoryStrip categories={list.facets.categories} conditions={conditions} />
                <FilterBar facets={list.facets} conditions={conditions} />
              </div>
            )}
            <p role="status" className="mt-4 text-ui text-ink-faint">
              {list && <span className="sr-only">{describeFilters(list.conditions)}</span>}
              {list ? describe(list, list.conditions) : "記事を読み込んでいます…"}
            </p>
            {list && list.items.length > 0 && (
              <>
                <Months articles={list.items} />
                <Pagination
                  conditions={conditions}
                  lastPage={lastPageOf(list)}
                  onMove={returnToTop}
                />
              </>
            )}
            {list && list.items.length === 0 && (
              <WayOut list={list} conditions={conditions} onMove={returnToTop} />
            )}
          </>
        )}
      </Answer>
    </section>
  );
}

type WayOutProps = {
  list: ArticlePage;
  conditions: Conditions;
  /** 押したあとに呼ぶ */
  onMove: () => void;
};

/** 見せる記事がないときに、記事のあるところへ案内する。 */
function WayOut({ list, conditions, onMove }: WayOutProps) {
  if (list.total === 0 && chosenFilters(conditions).length === 0) return null;

  const [name, changes] =
    list.total > 0
      ? ["最後のページへ", { page: lastPageOf(list) }]
      : ["絞り込みをすべて外す", NO_FILTERS];
  return (
    <SwitchLink
      href={hrefWith(conditions, changes)}
      onClick={onMove}
      className="inline-flex min-h-control items-center font-bold underline underline-offset-3"
    >
      {name}
    </SwitchLink>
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

/** 絞り込みを読み上げで伝える。件数が同じものを選び直したときに、選べたことが分かるようにする。 */
function describeFilters(conditions: Conditions): string {
  const names = chosenFilters(conditions).map(({ name }) => name);
  return names.length > 0 ? `${names.join("、")} で絞り込んでいます。` : "";
}

/** 一覧が何を見せているかを伝える。並び順も入れて、並べ替えたことが読み上げでも伝わるようにする。 */
function describe(list: ArticlePage, conditions: Conditions): string {
  const { items, total, page, per_page } = list;
  const order = conditions.sort === "newest" ? "新しい順" : "古い順";
  const first = (page - 1) * per_page + 1;
  const [count, from, to] = [total, first, first + items.length - 1].map((n) =>
    n.toLocaleString("ja-JP"),
  );

  if (total === 0) {
    const filtered = chosenFilters(conditions).length > 0;
    return filtered ? "条件に合う記事はありません。" : "記事はまだありません。";
  }
  if (items.length === 0) return "このページに記事はありません。";
  if (items.length === total) return `${count} 件を、${order}に並べています`;
  return `${count} 件のうち、${order}に ${from}〜${to} 件目`;
}

function lastPageOf({ total, per_page }: ArticlePage): number {
  return Math.ceil(total / per_page);
}
