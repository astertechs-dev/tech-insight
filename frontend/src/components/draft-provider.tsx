"use client";

import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, use, useState, useSyncExternalStore } from "react";
import { articleQuery } from "@/lib/api/queries";
import { DraftStore, UNREAD } from "@/lib/draft";

const Drafts = createContext<((name: string) => DraftStore) | undefined>(undefined);

/** 書いている記事の置き場所。画面を移っても、送った結果を受け取れるように、どの画面よりも外に置く。 */
export function DraftProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [find] = useState(() => createDrafts(client));
  return <Drafts value={find}>{children}</Drafts>;
}

/**
 * 書いている記事と、その今の様子を答える。
 *
 * @param name どの記事の書きかけか
 */
export function useDraft(name: string) {
  const store = use(Drafts)!(name);
  const writing = useSyncExternalStore(store.watch, store.read, () => UNREAD);
  return { store, writing };
}

/**
 * 残してある書きかけを、書く画面の外から見る。
 *
 * @param name どの記事の書きかけか
 */
export function useWritten(name: string) {
  const store = use(Drafts)!(name);
  return useSyncExternalStore(store.peek, store.read, () => UNREAD).written;
}

function createDrafts(client: QueryClient) {
  const stores = new Map<string, DraftStore>();
  return (name: string) => {
    const { queryKey } = articleQuery(Number(name));
    const store =
      stores.get(name) ?? new DraftStore(name, () => client.invalidateQueries({ queryKey }));
    stores.set(name, store);
    return store;
  };
}
