import type { QueryClient } from "@tanstack/react-query";
import { setTimeout as sleep } from "node:timers/promises";
import type { Conditions } from "../conditions";
import { articleQuery, articlesQuery, firstOf, relatedQuery } from "./queries";

/** 本文と一覧が揃ってから、関連する記事を待つ長さ */
const RELATED_WAIT_MS = 300;

/**
 * 一覧と、その横に見せる記事を、画面を返す前に受け取っておく。
 *
 * 受け取れなくても画面は返し、続きをブラウザーに任せる。理由も、ブラウザーで受け取って伝える。
 *
 * @param article 選んで開いた記事の番号。省くと、一覧の始めの記事を受け取る
 */
export async function prefetchExplorer(
  client: QueryClient,
  conditions: Conditions,
  article?: number,
): Promise<void> {
  const list = articlesQuery(conditions);
  if (article !== undefined) {
    await Promise.all([client.prefetchQuery(list), prefetchArticle(client, article)]);
    return;
  }
  await client.prefetchQuery(list);
  const articles = client.getQueryData(list.queryKey);
  const first = articles?.items && firstOf(articles);
  if (first) await prefetchArticle(client, first.id);
}

async function prefetchArticle(client: QueryClient, id: number): Promise<void> {
  const related = client.prefetchQuery(relatedQuery(id));
  await client.prefetchQuery(articleQuery(id));
  // 関連する記事がなくても読み始められるので、遅ければ、続きをブラウザーに任せる
  await Promise.race([related, sleep(RELATED_WAIT_MS)]);
}
