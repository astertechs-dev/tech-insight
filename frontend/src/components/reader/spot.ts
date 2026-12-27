"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { type Articles, articlesQuery, summariesOf } from "@/lib/api/queries";
import type { ArticleSummary } from "@/lib/api/schema";
import { type Conditions, hrefWith } from "@/lib/conditions";
import { nearName } from "@/lib/nearness";
import { useAnswer } from "../answer";
import { lastPageOf } from "../list/pages";

/** 一覧の中での、開いている記事の位置 */
export type Spot = {
  article: ArticleSummary;
  /** 一覧の先頭から数えた番号 */
  number: number;
  /** 一覧の件数。質問に近い記事なら、近い記事だけの件数 */
  total: number;
  /** 質問に近いか。質問していなければ `undefined` */
  near?: boolean;
  /** 質問に、いちばん近い記事か。合うと言い切れないものは、含めない */
  nearest: boolean;
  /** 並べた記事の呼び方 */
  group: string;
  /** 前後の記事の URL。ページの端なら、隣のページも開く。前後に記事がなければ `undefined` */
  previous?: string;
  next?: string;
};

/** ページの端に、この件数まで近づいたら、隣のページを先に受け取っておく */
const NEAR_EDGE = 2;

/** 先に受け取っておく一覧。失敗しても、頼まれたものではないので伝えず、受け取れるまで 3 秒ごとに尋ね直す */
const inAdvance = (conditions: Conditions) =>
  queryOptions({
    ...articlesQuery(conditions),
    refetchInterval: ({ state }) => state.status === "error" && 3_000,
  });

/** 開いている記事の位置を、横に並んでいる一覧から求める。一覧にない記事なら `undefined` */
export function useSpot(id: number, conditions: Conditions): Spot | undefined {
  const { data: articles } = useAnswer(articlesQuery(conditions));
  const listed = articles ? summariesOf(articles) : [];
  const at = listed.findIndex((article) => article.id === id);
  const article = listed[at];

  // 次の一覧を待つ間も、見えている一覧の中で移れるように、受け取ったときの条件を使う
  const shown = articles?.conditions ?? conditions;
  const { page } = shown;
  const lastPage = articles ? lastPageOf(articles) : page;
  const previousPage = useQuery({
    ...inAdvance({ ...shown, page: page - 1 }),
    enabled: !!article && at < NEAR_EDGE && page > 1,
  });
  const nextPage = useQuery({
    ...inAdvance({ ...shown, page: page + 1 }),
    enabled: !!article && at >= listed.length - NEAR_EDGE && page < lastPage,
  });

  if (!articles || !article) return undefined;

  const number = (page - 1) * articles.per_page + at + 1;
  const near = articles.kind === "ranking" ? number <= articles.near.count : undefined;
  const linkTo = (neighbor: ArticleSummary | undefined, page: number) =>
    neighbor && hrefWith(shown, { article: neighbor.id, page });
  return {
    article,
    number,
    total: articles.kind === "ranking" && near ? articles.near.count : articles.total,
    near,
    nearest: articles.kind === "ranking" && articles.near.strong && !!near && number === 1,
    group: groupOf(articles, near),
    previous:
      at > 0
        ? linkTo(listed[at - 1], page)
        : linkTo(previousPage.data && summariesOf(previousPage.data).at(-1), page - 1),
    next:
      at < listed.length - 1
        ? linkTo(listed[at + 1], page)
        : linkTo(nextPage.data && summariesOf(nextPage.data)[0], page + 1),
  };
}

function groupOf(articles: Articles, near: boolean | undefined): string {
  switch (articles.kind) {
    case "ranking":
      return near ? nearName(articles.near) : "離れた記事";
    case "matches":
      return "語を含む記事";
    case "listing":
      return articles.conditions.sort === "newest" ? "新しい順" : "古い順";
  }
}
