import { dehydrate } from "@tanstack/react-query";
import { NewArticle } from "@/components/editor/new-article";
import { Prefetched } from "@/components/prefetched";
import { choicesQuery } from "@/lib/api/queries";
import { createQueryClient } from "@/lib/query-client";

export default async function NewArticlePage() {
  const queryClient = createQueryClient();
  await queryClient.prefetchQuery(choicesQuery());

  return (
    <Prefetched state={dehydrate(queryClient)}>
      <NewArticle />
    </Prefetched>
  );
}
