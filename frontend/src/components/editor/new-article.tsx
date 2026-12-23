"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { postArticle } from "@/lib/api/mutations";
import { EMPTY_DRAFT, toInput } from "@/lib/draft";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useDraft } from "../draft-provider";
import { Main } from "../main";
import { useNotify } from "../notice-provider";
import { PageTitle } from "../page-title";
import { ArticleForm } from "./article-form";
import { EditorHead } from "./editor-head";

/** 新しい記事を書いて、公開する画面。 */
export function NewArticle() {
  const { store, writing } = useDraft("new");
  const { written, replaced, saved, sending, refusal, published, watched } = writing;
  const draft = written?.draft ?? EMPTY_DRAFT;
  const router = useRouter();
  const client = useQueryClient();
  const notify = useNotify();

  useEffect(() => {
    if (published) router.replace(`/articles/${published}`);
  }, [published, router]);

  async function publish() {
    // 続けて書く人のために、著者の名前だけを残す
    const next = { draft: { ...EMPTY_DRAFT, author: draft.author } };
    const done = await store.publish(
      draft,
      async () => {
        try {
          return (await postArticle(toInput(draft))).id;
        } finally {
          // 返事が届かなくても、公開できていることがある
          void client.invalidateQueries();
        }
      },
      next,
    );
    if (done) notify("公開しました");
    else if (!store.read().watched)
      notify("公開できませんでした。書きかけは残っています。", {
        href: "/articles/new",
        name: "書く画面を開く",
      });
  }

  const started = draft.title || draft.content || draft.category || draft.published_at;

  return (
    <Main shape="writing">
      <PageTitle name="記事を書く" />
      <EditorHead
        name="記事を書く"
        note="書きかけは、このブラウザーに自動で残ります。"
        saved={saved}
      >
        {replaced ? (
          <Button onClick={() => store.write(replaced)}>消したものを元に戻す</Button>
        ) : (
          started && (
            <Button onClick={() => store.replace()} aria-disabled={sending}>
              すべて消す
            </Button>
          )
        )}
        <Link href="/" className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`}>
          一覧に戻る
        </Link>
      </EditorHead>
      <ArticleForm
        action="publish"
        draft={draft}
        ready={watched}
        onChange={(changes) => store.write({ draft: { ...draft, ...changes } })}
        refusal={refusal}
        sending={sending}
        onSubmit={publish}
      />
    </Main>
  );
}
