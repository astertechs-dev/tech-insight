import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { NewArticle } from "@/components/editor/new-article";
import { choicesQuery } from "@/lib/api/queries";
import { createQueryClient } from "@/lib/query-client";

export default async function NewArticlePage() {
  const queryClient = createQueryClient();
  await queryClient.prefetchQuery(choicesQuery());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <NewArticle />
    </HydrationBoundary>
  );
}
