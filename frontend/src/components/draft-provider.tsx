"use client";

import { createContext, type ReactNode, use, useState } from "react";
import { DraftStore } from "@/lib/draft";

const Drafts = createContext<((name: string) => DraftStore) | undefined>(undefined);

/** 書いている記事の置き場所。画面を移っても、送った結果を受け取れるように、どの画面よりも外に置く。 */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [find] = useState(createDrafts);
  return <Drafts value={find}>{children}</Drafts>;
}

/** @param name どの記事の書きかけか */
export function useDraftStore(name: string): DraftStore {
  return use(Drafts)!(name);
}

function createDrafts() {
  const stores = new Map<string, DraftStore>();
  return (name: string) => {
    const store = stores.get(name) ?? new DraftStore(name);
    stores.set(name, store);
    return store;
  };
}
