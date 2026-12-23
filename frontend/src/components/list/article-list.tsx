"use client";

import { type ReactNode, useRef } from "react";
import { articlesQuery, type Listing, type Ranking } from "@/lib/api/queries";
import { chosenFilters, type Conditions, listName } from "@/lib/conditions";
import { Answer } from "../answer";
import { CategoryStrip } from "../filters/category-strip";
import { PageTitle } from "../page-title";
import { RankedArticles } from "../search/ranked-articles";
import { ListHeader } from "./list-header";
import { ListStatus } from "./list-status";
import { Months } from "./months";
import { lastPageOf } from "./pages";
import { Pagination } from "./pagination";
import { WayOut } from "./way-out";

/** 条件に合う記事を並べる。質問があれば近い順に、なければ公開した日の順に並べる。 */
export function ArticleList({ conditions }: { conditions: Conditions }) {
  const list = useRef<HTMLDivElement>(null);
  const name = listName(conditions);
  const details = chosenFilters(conditions).map(({ name }) => name);
  if (conditions.page > 1) details.push(`${conditions.page} ページ目`);

  function returnToTop() {
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView();
  }

  return (
    <>
      <PageTitle name={details.length > 0 ? `${name}（${details.join("、")}）` : name} />
      <Answer query={articlesQuery(conditions)}>
        {(articles) => (
          <>
            {articles && <Summary articles={articles} conditions={conditions} />}
            <div ref={list} role="group" aria-label="一覧" tabIndex={-1} className="outline-none">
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
            </div>
          </>
        )}
      </Answer>
    </>
  );
}

type SummaryProps = { articles: Listing | Ranking; conditions: Conditions };

/** 並べた記事の全体を伝える。質問への答えは、カテゴリごとの件数より先に見せる。 */
function Summary({ articles, conditions }: SummaryProps) {
  const { categories } = articles.facets;
  // 順を変えても、key が同じなら作り直されない
  const header = <ListHeader key="header" articles={articles} conditions={conditions} />;
  const strip = <CategoryStrip key="strip" categories={categories} conditions={conditions} />;
  return articles.kind === "ranking" ? [header, strip] : [strip, header];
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
