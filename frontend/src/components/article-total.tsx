"use client";

import { useQuery } from "@tanstack/react-query";
import { articlesQuery } from "@/lib/api/queries";
import { Failure } from "./failure";

export function ArticleTotal() {
  const { data, error, refetch, isFetching } = useQuery(articlesQuery());

  if (data) return <p>{data.total.toLocaleString("ja-JP")} 件の記事があります。</p>;
  if (error) {
    return <Failure reason={error.reason} onRetry={() => refetch()} retrying={isFetching} />;
  }
  return <p role="status">記事を読み込んでいます…</p>;
}
