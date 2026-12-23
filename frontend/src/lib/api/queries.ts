import { queryOptions } from "@tanstack/react-query";
import type { Conditions } from "../conditions";
import { callApi } from "./client";
import type { ArticleFacets, ArticlePage } from "./schema";

/** 公開した日の順に並べた記事 */
export type Listing = ArticlePage & { conditions: Conditions; facets: ArticleFacets };

/**
 * 条件に合う記事の一覧と、絞り込みの選択肢ごとの件数。
 *
 * 次の一覧を待つ間も説明が食い違わないように、受け取ったときの条件も一緒に返す。
 */
export function articlesQuery(conditions: Conditions) {
  return queryOptions({
    queryKey: ["articles", conditions],
    queryFn: async ({ signal }): Promise<Listing> => {
      const { category, author, year, sort, page } = conditions;
      const filters = { category, author, year };
      const [list, facets] = await Promise.all([
        callApi((api) =>
          api.GET("/api/v1/articles", { params: { query: { ...filters, sort, page } }, signal }),
        ),
        callApi((api) =>
          api.GET("/api/v1/articles/facets", { params: { query: filters }, signal }),
        ),
      ]);
      return { conditions, facets, ...list };
    },
  });
}
