import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { setTimeout as sleep } from "node:timers/promises";
import { Explorer } from "@/components/explorer";
import { Markdown } from "@/components/markdown/markdown";
import { isNotFound } from "@/lib/api/error";
import { articleQuery, articlesQuery, relatedQuery } from "@/lib/api/queries";
import { articleIn, parseConditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";

/** 本文と一覧が揃ってから、関連する記事を待つ長さ */
const RELATED_WAIT_MS = 300;

export default async function ArticlePage({ params, searchParams }: PageProps<"/articles/[id]">) {
  const id = articleIn(`/articles/${(await params).id}`);
  if (!id) notFound();

  const queryClient = createQueryClient();
  const article = articleQuery(id);
  const related = queryClient.prefetchQuery(relatedQuery(id));
  // 最初の画面と同じく、受け取れなくても画面は返す。記事がないと分かったときだけ、そう伝える
  await Promise.all([
    queryClient.prefetchQuery(article),
    queryClient.prefetchQuery(articlesQuery(parseConditions(await searchParams))),
  ]);
  // 関連する記事がなくても読み始められるので、遅ければ、続きをブラウザーに任せる
  await Promise.race([related, sleep(RELATED_WAIT_MS)]);
  if (isNotFound(queryClient.getQueryState(article.queryKey)?.error)) notFound();

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      {/* 後から読み込む部品で組み立てると、React は長い本文を隠して返し、JavaScript が動いてから見せる */}
      <Explorer Markdown={Markdown} />
    </HydrationBoundary>
  );
}
