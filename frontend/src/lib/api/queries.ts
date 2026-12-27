import { queryOptions } from "@tanstack/react-query";
import type { Conditions } from "../conditions";
import { inShownOrder } from "../nearness";
import { callApi } from "./client";
import type {
  ArticleFacets,
  ArticlePage,
  ArticleSummary,
  KeywordResults,
  RelatedArticles,
  SemanticResults,
} from "./schema";

/** 公開した日の順に並べた記事 */
export type Listing = ArticlePage & {
  kind: "listing";
  conditions: Conditions;
  facets: ArticleFacets;
};

/** 質問に近い順に並べた記事 */
export type Ranking = SemanticResults & { kind: "ranking"; conditions: Conditions };

/** 語を含む記事。題名に含む記事を先に、それぞれ新しい順に並ぶ */
export type Matches = KeywordResults & { kind: "matches"; conditions: Conditions };

export type Articles = Listing | Ranking | Matches;

/** 質問に近い記事を 1 度に受け取る件数。近い記事を、主題ごとにまとめて見渡せるようにする。API が受け付ける、いちばん多い件数 */
const RANKING_PER_PAGE = 100;

/** 並べた記事を、画面に並べる順に答える。 */
export function summariesOf(articles: Articles): ArticleSummary[] {
  switch (articles.kind) {
    case "listing":
      return articles.items;
    case "matches":
      return articles.items.map(({ article }) => article);
    case "ranking":
      return inShownOrder(articles).map(({ article }) => article);
  }
}

/** 記事を選ぶまで、一覧の横に見せる記事。質問に近い記事がなければ、答えと取り違えないように、見せない。 */
export function firstOf(articles: Articles): ArticleSummary | undefined {
  if (articles.kind === "ranking" && articles.near.count === 0) return undefined;
  return summariesOf(articles)[0];
}

/** 記事を書くときに選べるカテゴリと、これまでの著者 */
export function choicesQuery() {
  return queryOptions({
    queryKey: ["choices"],
    queryFn: ({ signal }) => callApi((api) => api.GET("/api/v1/articles/facets", { signal })),
  });
}

/** 記事 1 件の全文 */
export function articleQuery(id: number) {
  return queryOptions({
    queryKey: ["article", id],
    queryFn: ({ signal }) => getArticle(id, signal),
  });
}

/** 記事 1 件の全文を、今すぐ受け取る。待つ間に画面を離れても、`signal` を渡さなければ、取りやめない。 */
export function getArticle(id: number, signal?: AbortSignal) {
  return callApi((api) =>
    api.GET("/api/v1/articles/{article_id}", { params: { path: { article_id: id } }, signal }),
  );
}

/**
 * 記事 1 件と内容の近い記事と、題名も本文も同じ記事。
 *
 * 準備中の記事があれば、すべて比べられるようになるまで、3 秒ごとに尋ね直す。
 */
export function relatedQuery(id: number) {
  return queryOptions({
    queryKey: ["related", id],
    queryFn: ({ signal }) =>
      callApi((api) =>
        api.GET("/api/v1/articles/{article_id}/related", {
          params: { path: { article_id: id } },
          signal,
        }),
      ),
    refetchInterval: ({ state: { data } }) => !!data && data.pending > 0 && 3_000,
  });
}

/** 関連する記事を、近いものから順に、まとめて答える。 */
export const relatedTo = ({ similar, same_content }: RelatedArticles): ArticleSummary[] => [
  ...similar.map(({ article }) => article),
  ...same_content,
];

/**
 * 条件に合う記事と、絞り込みの選択肢ごとの件数。
 *
 * 次の記事を待つ間も説明が食い違わないように、受け取ったときの条件も一緒に返す。
 * 準備中の記事があれば、すべて探せるようになるまで、3 秒ごとに尋ね直す。
 */
export function articlesQuery(place: Conditions) {
  // どの記事を開いていても、並ぶ記事は変わらない
  const conditions = { ...place, article: undefined };
  const { q, mode, ...others } = conditions;
  return queryOptions({
    // 探すものがなければ、探し方を変えても、並ぶ記事は変わらない
    queryKey: ["articles", q ? conditions : others],
    queryFn: ({ signal }): Promise<Articles> => {
      if (!q) return list(conditions, signal);
      return mode === "semantic" ? rank(q, conditions, signal) : match(q, conditions, signal);
    },
    refetchInterval: ({ state: { data } }) => data?.kind === "ranking" && data.pending > 0 && 3_000,
  });
}

async function list(conditions: Conditions, signal: AbortSignal): Promise<Listing> {
  const { category, author, year, sort, page } = conditions;
  const filters = { category, author, year };
  const [articles, facets] = await Promise.all([
    callApi((api) =>
      api.GET("/api/v1/articles", { params: { query: { ...filters, sort, page } }, signal }),
    ),
    callApi((api) => api.GET("/api/v1/articles/facets", { params: { query: filters }, signal })),
  ]);
  return { kind: "listing", conditions, facets, ...articles };
}

async function rank(q: string, conditions: Conditions, signal: AbortSignal): Promise<Ranking> {
  const { category, author, year, page } = conditions;
  const results = await callApi((api) =>
    api.GET("/api/v1/search/semantic", {
      params: { query: { q, category, author, year, page, per_page: RANKING_PER_PAGE } },
      signal,
    }),
  );
  return { kind: "ranking", conditions, ...results };
}

async function match(q: string, conditions: Conditions, signal: AbortSignal): Promise<Matches> {
  const { category, author, year, page } = conditions;
  const results = await callApi((api) =>
    api.GET("/api/v1/search/keyword", {
      params: { query: { q, category, author, year, page } },
      signal,
    }),
  );
  return { kind: "matches", conditions, ...results };
}
