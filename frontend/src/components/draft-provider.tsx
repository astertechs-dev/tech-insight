"use client";

import { createContext, type ReactNode, use, useState, useSyncExternalStore } from "react";
import { DraftStore, UNREAD } from "@/lib/draft";

const Drafts = createContext<((name: string) => DraftStore) | undefined>(undefined);

/** 書いている記事の置き場所。画面を移っても、送った結果を受け取れるように、どの画面よりも外に置く。 */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [find] = useState(createDrafts);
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

function createDrafts() {
  const stores = new Map<string, DraftStore>();
  return (name: string) => {
    const store = stores.get(name) ?? new DraftStore(name);
    stores.set(name, store);
    return store;
  };
}
