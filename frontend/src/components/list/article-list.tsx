"use client";

import { type ReactNode, useRef } from "react";
import { type Articles, articlesQuery } from "@/lib/api/queries";
import type { Conditions } from "@/lib/conditions";
import { Answer } from "../answer";
import { MatchedArticles } from "../search/matched-articles";
import { RankedArticles } from "../search/ranked-articles";
import { ListedArticles } from "./listed-articles";
import { lastPageOf } from "./pages";
import { Pagination } from "./pagination";
import { WayOut } from "./way-out";

type ArticleListProps = {
  conditions: Conditions;
  /** 横に見せている記事の番号 */
  opened: number | undefined;
  /** ほかのページへ移ったあとに呼ぶ */
  onMove: () => void;
};

/** 条件に合う記事の一覧。 */
export function ArticleList({ conditions, opened, onMove }: ArticleListProps) {
  const list = useRef<HTMLDivElement>(null);

  function returnToTop() {
    list.current?.focus({ preventScroll: true });
    onMove();
  }

  return (
    <Answer query={articlesQuery(conditions)} failureClassName="mx-gutter">
      {(articles) => (
        <div ref={list} role="group" aria-label="一覧" tabIndex={-1} className="outline-none">
          {articles && articles.items.length > 0 && (
            <Rows articles={articles} opened={opened}>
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
      )}
    </Answer>
  );
}

type RowsProps = {
  articles: Articles;
  opened: number | undefined;
  /** 記事のあとに置くもの */
  children: ReactNode;
};

function Rows({ articles, opened, children }: RowsProps) {
  switch (articles.kind) {
    case "ranking":
      return (
        <RankedArticles ranking={articles} opened={opened}>
          {children}
        </RankedArticles>
      );
    case "matches":
      return (
        <>
          <MatchedArticles matches={articles} opened={opened} />
          {children}
        </>
      );
    case "listing":
      return (
        <>
          <ListedArticles listing={articles} opened={opened} />
          {children}
        </>
      );
  }
}
