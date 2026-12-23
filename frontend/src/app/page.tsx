import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { Explorer } from "@/components/explorer";
import { articlesQuery } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const conditions = parseConditions(await searchParams);
  const queryClient = createQueryClient();
  // 受け取れなくても画面は返し、続きをブラウザーに任せる。理由も、ブラウザーで受け取って伝える
  await queryClient.prefetchQuery(articlesQuery(conditions));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Explorer />
    </HydrationBoundary>
  );
}
