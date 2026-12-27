"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { articlesQuery, firstOf, summariesOf } from "@/lib/api/queries";
import { articleIn, isHome, parseConditions } from "@/lib/conditions";
import type { HomeView } from "@/lib/home-view";
import { useAnswer } from "./answer";
import { Home } from "./home";
import { ArticleList } from "./list/article-list";
import { ListHead } from "./list/list-head";
import type { WithMarkdown } from "./reader/article-body";
import { Reader } from "./reader/reader";
import { NothingFound } from "./search/nothing-found";
import { SearchBox } from "./search/search-box";
import { Split } from "./split";
import { chosenLink } from "./switch-link";
import { useInPlace } from "./travel";

type ExplorerProps = WithMarkdown & {
  /** サーバーで読んだ、はじめの画面での並べ方 */
  homeView?: HomeView;
};

/** 記事を探して、読む画面。URL が変わると、開き直さずに中身を入れ替える。 */
export function Explorer({ Markdown, homeView = "cards" }: ExplorerProps) {
  const split = useRef<Split>(null);
  const pathname = usePathname();
  const article = articleIn(pathname);
  const conditions = { ...parseConditions(Object.fromEntries(useSearchParams())), article };
  useInPlace();

  const { data, outdated, failure } = useAnswer(articlesQuery(conditions));
  // 形と横の記事は、見えている一覧に合わせる。先に変えると、画面が 2 回動く
  const listKey = JSON.stringify(data?.conditions);
  const latest = {
    home: isHome(pathname, conditions) && data?.kind === "listing",
    first: data && firstOf(data)?.id,
    listKey,
  };
  const [kept, keep] = useState(latest);
  // 読んでいる間に一覧を受け取り直して、始めの記事が変わっても、入れ替えない。一覧からなくなったときだけ替える
  const reading =
    kept.listKey === listKey &&
    latest.first !== undefined &&
    summariesOf(data!).some(({ id }) => id === kept.first);
  const settled = reading ? { ...latest, first: kept.first } : latest;
  const same =
    kept.home === settled.home && kept.first === settled.first && kept.listKey === listKey;
  if (!outdated && !same) keep(settled);
  const { home, first } = outdated ? kept : settled;

  // はじめの画面から移ると、押したものがなくなる。続けて操作できるように、一覧の見出しへ移る
  const leaving = useRef<"start" | "startReading">(undefined);
  const wasHome = useRef(home);
  useLayoutEffect(() => {
    if (wasHome.current === home) return;
    wasHome.current = home;
    if (home)
      chosenLink()?.focus(); // 「戻る」で帰ってきたら、開いた記事のカードから続けられるようにする
    else if (leaving.current) split.current?.[leaving.current]();
    leaving.current = undefined;
  }, [home]);

  if (home && article === undefined && data?.kind === "listing") {
    return (
      <Home
        conditions={conditions}
        listing={data}
        view={homeView}
        waiting={outdated}
        onLeave={() => void (leaving.current = "start")}
        onOpen={() => void (leaving.current = "startReading")}
      />
    );
  }

  const shown = article ?? first;
  const start = () => split.current?.start();
  return (
    <Split
      ref={split}
      article={article}
      shown={shown}
      listKey={listKey}
      waiting={outdated}
      head={
        <ListHead
          articles={data}
          conditions={conditions}
          waiting={outdated}
          failed={failure !== null}
          onAsk={start}
        />
      }
      list={
        <ArticleList
          conditions={conditions}
          opened={shown}
          onMove={() => split.current?.showList()}
        />
      }
      ask={
        <SearchBox
          conditions={conditions}
          compact
          missed={data?.kind === "matches" && data.total === 0 ? data.conditions.q : undefined}
          onAsk={start}
        />
      }
      reader={
        shown !== undefined ? (
          <Reader
            id={shown}
            preview={article === undefined}
            // 質問した答えなら、狭い画面でも、一覧より先に見せる
            leading={data?.kind === "ranking"}
            conditions={conditions}
            Markdown={Markdown}
            onReturn={() => split.current?.returnToList() ?? false}
          />
        ) : (
          data && data.kind !== "listing" && <NothingFound articles={data} onAsk={start} />
        )
      }
    />
  );
}
