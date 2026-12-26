import { dehydrate } from "@tanstack/react-query";
import { cookies } from "next/headers";
import { Explorer } from "@/components/explorer";
import { Prefetched } from "@/components/prefetched";
import { prefetchExplorer } from "@/lib/api/prefetch";
import { articlesQuery } from "@/lib/api/queries";
import { isHome, parseConditions } from "@/lib/conditions";
import { HOME_VIEW_COOKIE, parseHomeView } from "@/lib/home-view";
import { createQueryClient } from "@/lib/query-client";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const conditions = parseConditions(await searchParams);
  const home = isHome("/", conditions);
  const view = parseHomeView((await cookies()).get(HOME_VIEW_COOKIE)?.value);
  const queryClient = createQueryClient();
  if (home) await queryClient.prefetchQuery(articlesQuery(conditions));
  else await prefetchExplorer(queryClient, conditions);

  return (
    <Prefetched state={dehydrate(queryClient)}>
      {/* 本文を表示する部品は渡さない。渡すと、本文のないはじめの画面でも、いつも読み込まれる */}
      <Explorer homeView={view} />
    </Prefetched>
  );
}
