"use client";

import { useQuery } from "@tanstack/react-query";
import { articlesQuery } from "@/lib/api/queries";
import { Answer } from "./answer";

export function ArticleTotal() {
  const query = useQuery(articlesQuery());

  return (
    <Answer query={query}>
      {(data) => (
        <p role="status">
          {data
            ? `${data.total.toLocaleString("ja-JP")} 件の記事があります。`
            : "記事を読み込んでいます…"}
        </p>
      )}
    </Answer>
  );
}
