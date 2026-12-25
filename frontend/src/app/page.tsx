import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { Explorer } from "@/components/explorer";
import { prefetchExplorer } from "@/lib/api/prefetch";
import { articlesQuery } from "@/lib/api/queries";
import { isHome, parseConditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const conditions = parseConditions(await searchParams);
  const home = isHome("/", conditions);
  const queryClient = createQueryClient();
  if (home) await queryClient.prefetchQuery(articlesQuery(conditions));
  else await prefetchExplorer(queryClient, conditions);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      {/* 本文を表示する部品は渡さない。渡すと、本文のないはじめの画面でも、いつも読み込まれる */}
      <Explorer />
    </HydrationBoundary>
  );
}
