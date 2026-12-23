import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { Explorer } from "@/components/explorer";
import { isNotFound } from "@/lib/api/error";
import { articleQuery, articlesQuery, relatedQuery } from "@/lib/api/queries";
import { articleIn, parseConditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

export default async function ArticlePage({ params, searchParams }: PageProps<"/articles/[id]">) {
  const id = articleIn(`/articles/${(await params).id}`);
  if (!id) notFound();

  const queryClient = createQueryClient();
  const article = articleQuery(id);
  // 最初の画面と同じく、受け取れなくても画面は返す。記事がないと分かったときだけ、そう伝える
  await Promise.all([
    queryClient.prefetchQuery(article),
    queryClient.prefetchQuery(relatedQuery(id)),
    queryClient.prefetchQuery(articlesQuery(parseConditions(await searchParams))),
  ]);
  if (isNotFound(queryClient.getQueryState(article.queryKey)?.error)) notFound();

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Explorer />
    </HydrationBoundary>
  );
}
