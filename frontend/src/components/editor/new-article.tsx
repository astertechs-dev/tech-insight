"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { postArticle } from "@/lib/api/mutations";
import { toInput, UNREAD } from "@/lib/draft";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useDraftStore } from "../draft-provider";
import { Main } from "../main";
import { PageTitle } from "../page-title";
import { ArticleForm } from "./article-form";

/** 新しい記事を書いて、公開する画面。 */
export function NewArticle() {
  const store = useDraftStore("new");
  const writing = useSyncExternalStore(store.watch, store.read, () => UNREAD);
  const { draft, cleared, saved, sending, refusal, published, watched } = writing;
  const router = useRouter();
  const client = useQueryClient();

  useEffect(() => {
    if (published) router.replace(`/articles/${published}`);
  }, [published, router]);

  function publish() {
    void store.publish(async (written) => {
      try {
        return (await postArticle(toInput(written))).id;
      } finally {
        // 返事が届かなくても、公開できていることがある
        void client.invalidateQueries();
      }
    });
  }

  const started = draft.title || draft.content || draft.category || draft.published_at;

  return (
    <Main shape="writing">
      <PageTitle name="記事を書く" />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-head">記事を書く</h1>
          {saved ? (
            <p className="mt-1 text-ui text-ink-faint">
              書きかけは、このブラウザーに自動で残ります。
            </p>
          ) : (
            <p role="alert" className="mt-1 flex items-center gap-1.5 text-ui text-danger">
              <CircleAlert size={15} aria-hidden className="flex-none" />
              このブラウザーには、書きかけを残せません。閉じると消えます。
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {cleared ? (
            <Button onClick={() => store.write(cleared)}>消したものを元に戻す</Button>
          ) : (
            started && (
              <Button onClick={() => store.clear()} aria-disabled={sending}>
                すべて消す
              </Button>
            )
          )}
          <Link href="/" className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`}>
            一覧に戻る
          </Link>
        </div>
      </div>
      <ArticleForm
        draft={draft}
        ready={watched}
        onChange={(changes) => store.write(changes)}
        refusal={refusal}
        sending={sending}
        onSubmit={publish}
      />
    </Main>
  );
}
