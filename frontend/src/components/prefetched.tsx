"use client";

import { type DehydratedState, HydrationBoundary } from "@tanstack/react-query";
import { type ReactNode, useEffect } from "react";

/** もう使ったもの */
const used = new WeakSet<DehydratedState>();

type PrefetchedProps = {
  /** サーバーで受け取ったもの。`dehydrate` で作る */
  state: DehydratedState;
  children: ReactNode;
};

/**
 * サーバーで先に受け取ったものを、中の部品に使わせる。
 *
 * 「戻る」で帰ると、Next.js は、前に見せた画面を、そのとき受け取ったものと一緒に戻す。また使うと、
 * その後で消した記事が戻ってくるので、1 度しか使わない。
 */
export function Prefetched({ state, children }: PrefetchedProps) {
  useEffect(() => {
    used.add(state);
  }, [state]);

  return (
    <HydrationBoundary state={used.has(state) ? undefined : state}>{children}</HydrationBoundary>
  );
}
