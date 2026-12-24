"use client";

import { type ReactNode, useRef } from "react";
import { type Articles, articlesQuery } from "@/lib/api/queries";
import { chosenFilters, type Conditions, isWhole, listName } from "@/lib/conditions";
import { Answer } from "../answer";
import { Overview } from "../grains/overview";
import { PageTitle } from "../page-title";
import { MatchedArticles } from "../search/matched-articles";
import { RankedArticles } from "../search/ranked-articles";
import { ListHeader } from "./list-header";
import { ListStatus } from "./list-status";
import { Months } from "./months";
import { lastPageOf } from "./pages";
import { Pagination } from "./pagination";
import { WayOut } from "./way-out";

type ArticleListProps = {
  conditions: Conditions;
  /** 上に見せたいものが見えるところまで、画面を送る。省くと、いちばん上に戻す */
  scrollTo: (target?: HTMLElement) => void;
};

/** 条件に合う記事を、図と一覧で見せる。 */
export function ArticleList({ conditions, scrollTo }: ArticleListProps) {
  const list = useRef<HTMLDivElement>(null);
  const name = listName(conditions);
  const details = chosenFilters(conditions).map(({ name }) => name);
  if (conditions.page > 1) details.push(`${conditions.page} ページ目`);

  function returnToTop() {
    if (!list.current) return;
    list.current.focus({ preventScroll: true });
    scrollTo(list.current);
  }

  /** すべての記事から絞り込むと、上の見出しと図がなくなる。留まると、並んだ記事の始めが隠れる。 */
  function showFromTop() {
    if (isWhole(conditions)) scrollTo();
  }

  return (
    <>
      {/* 記事を読んでいる間は、記事の題名を出す */}
      {!conditions.article && (
        <PageTitle name={details.length > 0 ? `${name}（${details.join("、")}）` : name} />
      )}
      <Answer
        query={articlesQuery(conditions)}
        waiting={conditions.q ? "探しています…" : "記事を読み込んでいます…"}
      >
        {(articles) => (
          <>
            {articles && (
              <Summary articles={articles} conditions={conditions} onChoose={showFromTop} />
            )}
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

type SummaryProps = {
  articles: Articles;
  conditions: Conditions;
  /** 絞り込みを選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 並べた記事の全体を伝える。探した結果の答えは、図より先に見せる。 */
function Summary(props: SummaryProps) {
  // 順を変えても、key が同じなら作り直されない。質問すると、図の粒が動いて並び直す
  const header = <ListHeader key="header" {...props} />;
  const overview = <Overview key="overview" {...props} />;
  const { articles } = props;
  return articles.kind === "listing" ? [overview, header] : [header, overview];
}

type RowsProps = {
  articles: Articles;
  /** 記事のあとに置くもの */
  children: ReactNode;
};

function Rows({ articles, children }: RowsProps) {
  switch (articles.kind) {
    case "ranking":
      return <RankedArticles ranking={articles}>{children}</RankedArticles>;
    case "matches":
      return <MatchedArticles matches={articles}>{children}</MatchedArticles>;
    case "listing":
      return (
        <>
          <Months listing={articles} />
          {children}
        </>
      );
  }
}
