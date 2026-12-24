"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { articlesQuery } from "@/lib/api/queries";
import {
  articleIn,
  chosenFilters,
  type Conditions,
  isWhole,
  listName,
  parseConditions,
} from "@/lib/conditions";
import { useAnswer } from "./answer";
import { ArticleList } from "./list/article-list";
import { Main } from "./main";
import type { WithMarkdown } from "./reader/article-body";
import { Reader } from "./reader/reader";
import { Examples } from "./search/examples";
import { SearchBox } from "./search/search-box";
import { RESULTS_ID, SideBySide } from "./side-by-side";
import { useCatchUp } from "./switch-link";
import { Waiting } from "./waiting";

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

  // 形は、見えている記事に合わせる。先に変えると、画面が 2 回動く
  const { data, outdated } = useAnswer(articlesQuery(conditions));
  const shown = data?.conditions ?? conditions;
  // 質問するか絞り込むかしたら、大きな見出しと質問の例を引っ込めて、記事を早く見せる
  const whole = isWhole(shown);

  // 見出しと質問の例が戻ると、その分だけ一覧が下がる。押していたところが、画面の外に出ないようにする
  useLayoutEffect(() => {
    const place = document.activeElement;
    if (whole && results.current?.contains(place)) place?.scrollIntoView({ block: "nearest" });
  }, [whole]);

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
          <h1 className={whole ? "pt-4 text-hero" : "sr-only"}>
            {whole ? "何を解決したいですか？" : headingOf(shown)}
          </h1>
        )}
        <div className={reading ? undefined : whole ? "mt-7" : STICKY_CLASSES}>
          <SearchBox
            conditions={conditions}
            compact={!whole || reading}
            onAsk={showResults}
            onReturn={() => scrollList()}
          />
        </div>
        {whole && !reading && (
          <div className="mt-3">
            <Examples conditions={conditions} onAsk={showResults} />
          </div>
        )}
        {/* 一覧の中に置くと、一覧が画面より下から始まるときに、見えない */}
        <Waiting active={outdated}>
          {conditions.q ? "探しています…" : "記事を読み込んでいます…"}
        </Waiting>
        <section
          ref={results}
          id={RESULTS_ID}
          tabIndex={-1}
          aria-label="記事の一覧"
          // 上に留まる入力欄に、移った先が隠れないようにする
          className={`@container outline-none ${reading ? "mt-4" : `roomy:**:scroll-mt-22 ${whole ? "mt-8" : "mt-2"}`}`}
        >
          <ArticleList conditions={conditions} scrollTo={scrollList} />
        </section>
      </SideBySide>
    </Main>
  );
}

/** 読み上げで、どの記事が並んでいるのかを伝える見出し。 */
function headingOf(conditions: Conditions): string {
  if (conditions.q) return listName(conditions);
  return `${chosenFilters(conditions)
    .map(({ name }) => name)
    .join("、")} の記事`;
}
