"use client";

import { useRef } from "react";
import { articlesQuery } from "@/lib/api/queries";
import { chosenFilters, type Conditions } from "@/lib/conditions";
import { Answer } from "../answer";
import { CategoryStrip } from "../filters/category-strip";
import { FilterBar } from "../filters/filter-bar";
import { PageTitle } from "../page-title";
import { ListStatus } from "./list-status";
import { Months } from "./months";
import { lastPageOf } from "./pages";
import { Pagination } from "./pagination";
import { SortSwitch } from "./sort-switch";
import { WayOut } from "./way-out";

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
        {(articles) => (
          <>
            {articles && (
              <div className="mt-4 grid gap-3">
                <CategoryStrip categories={articles.facets.categories} conditions={conditions} />
                <FilterBar facets={articles.facets} conditions={conditions} />
              </div>
            )}
            <ListStatus articles={articles} />
            {articles && articles.items.length > 0 && (
              <>
                <Months articles={articles.items} />
                <Pagination
                  conditions={conditions}
                  lastPage={lastPageOf(articles)}
                  onMove={returnToTop}
                />
              </>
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
