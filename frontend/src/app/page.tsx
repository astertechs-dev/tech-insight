import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { connection } from "next/server";
import { ArticleTotal } from "@/components/article-total";
import { Main } from "@/components/main";
import { articlesQuery } from "@/lib/api/queries";
import { createQueryClient } from "@/lib/query-client";

export default async function HomePage() {
  // 画面を組み立てるときには API がまだ動いていないので、開かれるまで待つ
  await connection();
  const queryClient = createQueryClient();
  // 受け取れなくても画面は返し、続きをブラウザーに任せる。理由も、ブラウザーで受け取って伝える
  await queryClient.prefetchQuery(articlesQuery());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Main>
        <h1 className="mb-6 text-verdict">TechInsight</h1>
        <ArticleTotal />
      </Main>
    </HydrationBoundary>
  );
}
