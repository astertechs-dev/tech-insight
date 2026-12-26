import { dehydrate } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { Explorer } from "@/components/explorer";
import { Markdown } from "@/components/markdown/markdown";
import { Prefetched } from "@/components/prefetched";
import { isNotFound } from "@/lib/api/error";
import { prefetchExplorer } from "@/lib/api/prefetch";
import { articleQuery } from "@/lib/api/queries";
import { articleIn, parseConditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

export default async function ArticlePage({ params, searchParams }: PageProps<"/articles/[id]">) {
  const id = articleIn(`/articles/${(await params).id}`);
  if (!id) notFound();

  const queryClient = createQueryClient();
  await prefetchExplorer(queryClient, parseConditions(await searchParams), id);
  // 記事がないと分かったときだけ、そう伝える
  if (isNotFound(queryClient.getQueryState(articleQuery(id).queryKey)?.error)) notFound();

  return (
    <Prefetched state={dehydrate(queryClient)}>
      {/* 後から読み込む部品で組み立てると、React は長い本文を隠して返し、JavaScript が動いてから見せる */}
      <Explorer Markdown={Markdown} />
    </Prefetched>
  );
}
