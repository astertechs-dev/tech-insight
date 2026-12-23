import { queryOptions } from "@tanstack/react-query";
import { callApi } from "./client";
import type { operations } from "./schema";

type ArticlesQuery = operations["list_articles_api_v1_articles_get"]["parameters"]["query"];

/** 記事の一覧。 */
export function articlesQuery(query: ArticlesQuery = {}) {
  return queryOptions({
    queryKey: ["articles", query],
    queryFn: ({ signal }) =>
      callApi((api) => api.GET("/api/v1/articles", { params: { query }, signal })),
  });
}
