"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";
import { articlesQuery } from "@/lib/api/queries";
import { articleIn, listName, parseConditions } from "@/lib/conditions";
import { useAnswer } from "./answer";
import { ArticleList } from "./list/article-list";
import { Main } from "./main";
import type { WithMarkdown } from "./reader/article-body";
import { Reader } from "./reader/reader";
import { Examples } from "./search/examples";
import { SearchBox } from "./search/search-box";
import { RESULTS_ID, SideBySide } from "./side-by-side";
import { useCatchUp } from "./switch-link";

const STICKY_CLASSES =
  "z-20 -mx-2 -mt-7 bg-linear-to-b from-ground from-85% to-transparent px-2 pt-3.5 pb-4 roomy:sticky roomy:top-0";

/** 記事を探して、読む画面。URL が変わると、開き直さずに中身を入れ替える。 */
export function Explorer({ Markdown }: WithMarkdown) {
  const view = useRef<SideBySide>(null);
  const results = useRef<HTMLElement>(null);
  const article = articleIn(usePathname());
  const reading = article !== undefined;
  const conditions = { ...parseConditions(Object.fromEntries(useSearchParams())), article };
  useCatchUp();

  // 入力欄の形は、見えている記事に合わせる。先に変えると、画面が 2 回動く
  const { data } = useAnswer(articlesQuery(conditions));
  const shown = data?.conditions ?? conditions;
  const asked = !!shown.q;

  const scrollList = (target?: HTMLElement) => view.current?.scrollList(target);

  /** 質問したら、結果を上から見られるようにする。 */
  function showResults() {
    results.current?.focus({ preventScroll: true });
    scrollList();
  }

  return (
    <Main shape={reading ? "reading" : "list"}>
      <SideBySide
        ref={view}
        article={article}
        reader={reading && <Reader id={article} conditions={conditions} Markdown={Markdown} />}
      >
        {/* 記事を読んでいる間は、記事の題名が、画面の見出しになる */}
        {!reading && (
          <h1 className={asked ? "sr-only" : "pt-4 text-hero"}>
            {asked ? listName(shown) : "何を解決したいですか？"}
          </h1>
        )}
        <div className={reading ? undefined : asked ? STICKY_CLASSES : "mt-8"}>
          <SearchBox
            conditions={conditions}
            compact={asked || reading}
            onAsk={showResults}
            onReturn={() => scrollList()}
          />
        </div>
        {!asked && !reading && <Examples conditions={conditions} onAsk={showResults} />}
        <section
          ref={results}
          id={RESULTS_ID}
          tabIndex={-1}
          aria-label="記事の一覧"
          // 上に留まる入力欄に、移った先が隠れないようにする
          className={`@container outline-none ${reading ? "mt-4" : `roomy:**:scroll-mt-22 ${asked ? "mt-2" : "mt-11"}`}`}
        >
          <ArticleList conditions={conditions} scrollTo={scrollList} />
        </section>
      </SideBySide>
    </Main>
  );
}
