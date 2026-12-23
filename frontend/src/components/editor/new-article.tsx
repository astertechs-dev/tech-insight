"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import type { ApiError } from "@/lib/api/error";
import { postArticle } from "@/lib/api/mutations";
import type { ArticleDetail } from "@/lib/api/schema";
import { type Draft, DraftStore, EMPTY_DRAFT, toInput } from "@/lib/draft";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { Main } from "../main";
import { PageTitle } from "../page-title";
import { ArticleForm, type Refusal } from "./article-form";

/** 新しい記事を書いて、公開する画面。 */
export function NewArticle() {
  const [store] = useState(() => new DraftStore("new"));
  const kept = useSyncExternalStore(store.watch, store.read, () => undefined);
  const [refusal, setRefusal] = useState<Refusal>();
  /** 消したもの。次に何かを書くまでは、元に戻せる */
  const [cleared, setCleared] = useState<Draft>();
  const router = useRouter();
  const client = useQueryClient();

  const publishing = useMutation<ArticleDetail, ApiError, Draft>({
    mutationFn: (draft) => postArticle(toInput(draft)),
    onSuccess: () => {
      store.finish();
      void client.invalidateQueries();
    },
  });

  function publish() {
    const { draft } = store.read();
    publishing.mutate(draft, {
      // 返事を待つ間にほかの画面へ移っていたら、呼ばれない
      onSuccess: ({ id }) => router.replace(`/articles/${id}`),
      onError: ({ reason }) => setRefusal({ sent: draft, reason }),
    });
  }

  function change(changes: Partial<Draft>) {
    store.write(changes);
    setCleared(undefined);
  }

  function clear() {
    setCleared(store.read().draft);
    setRefusal(undefined);
    store.write(EMPTY_DRAFT);
  }

  const draft = kept?.draft;
  const started = draft && (draft.title || draft.content || draft.category || draft.published_at);

  return (
    <Main shape="writing">
      <PageTitle name="記事を書く" />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-head">記事を書く</h1>
          {kept?.saved === false ? (
            <p role="alert" className="mt-1 flex items-center gap-1.5 text-ui text-danger">
              <CircleAlert size={15} aria-hidden className="flex-none" />
              このブラウザーには、書きかけを残せません。閉じると消えます。
            </p>
          ) : (
            <p className="mt-1 text-ui text-ink-faint">
              書きかけは、このブラウザーに自動で残ります。
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {cleared ? (
            <Button onClick={() => change(cleared)}>消したものを元に戻す</Button>
          ) : (
            started && <Button onClick={clear}>すべて消す</Button>
          )}
          <Link href="/" className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`}>
            一覧に戻る
          </Link>
        </div>
      </div>
      <ArticleForm
        draft={draft}
        onChange={change}
        refusal={refusal}
        // 公開できたら、記事が開くまで、続けて押せないままにする
        sending={publishing.isPending || publishing.isSuccess}
        onSubmit={publish}
      />
    </Main>
  );
}
