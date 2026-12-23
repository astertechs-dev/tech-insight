"use client";

import { useSearchParams } from "next/navigation";
import { parseConditions } from "@/lib/conditions";
import { ArticleList } from "./list/article-list";
import { Main } from "./main";

/** 最初の画面。URL の条件が変わると、開き直さずに中身を入れ替える。 */
export function Home() {
  const conditions = parseConditions(Object.fromEntries(useSearchParams()));

  return (
    <Main>
      <ArticleList conditions={conditions} />
    </Main>
  );
}
