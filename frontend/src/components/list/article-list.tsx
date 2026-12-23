"use client";

import { type ReactNode, useRef } from "react";
import { articlesQuery, type Listing, type Ranking } from "@/lib/api/queries";
import { chosenFilters, type Conditions, listName } from "@/lib/conditions";
import { Answer } from "../answer";
import { CategoryStrip } from "../filters/category-strip";
import { FilterBar } from "../filters/filter-bar";
import { PageTitle } from "../page-title";
import { RankedArticles } from "../search/ranked-articles";
import { Verdict } from "../search/verdict";
import { ListStatus } from "./list-status";
import { Months } from "./months";
import { lastPageOf } from "./pages";
import { Pagination } from "./pagination";
import { SortSwitch } from "./sort-switch";
import { WayOut } from "./way-out";

/** 条件に合う記事を並べる。質問があれば近い順に、なければ公開した日の順に並べる。 */
export function ArticleList({ conditions }: { conditions: Conditions }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const name = listName(conditions);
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
        {!conditions.q && <SortSwitch conditions={conditions} />}
      </header>
      <Answer query={articlesQuery(conditions)}>
        {(articles) => (
          <>
            {articles && (
              <div className="mt-4 grid grid-cols-1 gap-3">
                {articles.kind === "ranking" && (
                  <Verdict ranking={articles} conditions={conditions} />
                )}
                <CategoryStrip categories={articles.facets.categories} conditions={conditions} />
                <FilterBar facets={articles.facets} conditions={conditions} />
              </div>
            )}
            <ListStatus articles={articles} />
            {articles && articles.items.length > 0 && (
              <Rows articles={articles}>
                <Pagination
                  conditions={conditions}
                  lastPage={lastPageOf(articles)}
                  onMove={returnToTop}
                />
              </Rows>
            )}
            {articles?.items.length === 0 && (
              <WayOut articles={articles} conditions={conditions} onMove={returnToTop} />
            )}
          </>
        )}
      </Answer>
    </section>
  );
}

type RowsProps = {
  articles: Listing | Ranking;
  /** 記事のあとに置くもの */
  children: ReactNode;
};

function Rows({ articles, children }: RowsProps) {
  return articles.kind === "ranking" ? (
    <RankedArticles ranking={articles}>{children}</RankedArticles>
  ) : (
    <>
      <Months articles={articles.items} />
      {children}
    </>
  );
}
