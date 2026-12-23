"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useRef } from "react";
import { articlesQuery } from "@/lib/api/queries";
import { listName, parseConditions } from "@/lib/conditions";
import { ArticleList } from "./list/article-list";
import { Main } from "./main";
import { ExampleQuestions } from "./search/example-questions";
import { SearchBox } from "./search/search-box";

/** 最初の画面。URL の条件が変わると、開き直さずに中身を入れ替える。 */
export function Home() {
  const results = useRef<HTMLElement>(null);
  const conditions = parseConditions(Object.fromEntries(useSearchParams()));

  // 入力欄の形は、見えている記事に合わせる。先に変えると、画面が 2 回動く
  const { data } = useQuery({ ...articlesQuery(conditions), placeholderData: keepPreviousData });
  const shown = data?.conditions ?? conditions;
  const asked = !!shown.q;

  /** 質問したら、結果を上から見られるようにする。 */
  function showResults() {
    results.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  return (
    <Main>
      <h1 className={asked ? "sr-only" : "pt-4 text-hero"}>
        {asked ? listName(shown) : "何を解決したいですか？"}
      </h1>
      <div
        className={
          asked
            ? "z-20 -mx-2 -mt-7 bg-linear-to-b from-ground from-85% to-transparent px-2 pt-3.5 pb-4 [@media(min-height:40rem)]:sticky [@media(min-height:40rem)]:top-0"
            : "mt-8"
        }
      >
        <SearchBox conditions={conditions} compact={asked} onAsk={showResults} />
      </div>
      {!asked && <ExampleQuestions conditions={conditions} onAsk={showResults} />}
      <section
        ref={results}
        tabIndex={-1}
        aria-label="記事"
        className={`@container outline-none ${asked ? "mt-2" : "mt-11"}`}
      >
        <ArticleList conditions={conditions} />
      </section>
    </Main>
  );
}
