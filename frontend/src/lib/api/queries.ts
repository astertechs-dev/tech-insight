import { queryOptions } from "@tanstack/react-query";
import type { Conditions } from "../conditions";
import { callApi } from "./client";

/** 条件に合う記事の一覧。次の一覧を待つ間も説明が食い違わないように、受け取ったときの条件も一緒に返す。 */
export function articlesQuery(conditions: Conditions) {
  return queryOptions({
    queryKey: ["articles", conditions],
    queryFn: async ({ signal }) => ({
      conditions,
      ...(await callApi((api) =>
        api.GET("/api/v1/articles", { params: { query: conditions }, signal }),
      )),
    }),
  });
}
