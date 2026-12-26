import { dehydrate } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { EditArticle } from "@/components/editor/edit-article";
import { Prefetched } from "@/components/prefetched";
import { isNotFound } from "@/lib/api/error";
import { articleQuery, choicesQuery } from "@/lib/api/queries";
import { articleIn } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

export default async function EditArticlePage({ params }: PageProps<"/articles/[id]/edit">) {
  const id = articleIn(`/articles/${(await params).id}`);
  if (!id) notFound();

  const queryClient = createQueryClient();
  const article = articleQuery(id);
  await Promise.all([
    queryClient.prefetchQuery(article),
    queryClient.prefetchQuery(choicesQuery()),
  ]);
  if (isNotFound(queryClient.getQueryState(article.queryKey)?.error)) notFound();

  return (
    <Prefetched state={dehydrate(queryClient)}>
      <EditArticle id={id} />
    </Prefetched>
  );
}
