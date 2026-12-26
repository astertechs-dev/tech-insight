import { dehydrate } from "@tanstack/react-query";
import { Explorer } from "@/components/explorer";
import { Markdown } from "@/components/markdown/markdown";
import { Prefetched } from "@/components/prefetched";
import { prefetchExplorer } from "@/lib/api/prefetch";
import { parseConditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

export default async function ArticlesPage({ searchParams }: PageProps<"/articles">) {
  const queryClient = createQueryClient();
  await prefetchExplorer(queryClient, parseConditions(await searchParams));

  return (
    <Prefetched state={dehydrate(queryClient)}>
      <Explorer Markdown={Markdown} />
    </Prefetched>
  );
}
