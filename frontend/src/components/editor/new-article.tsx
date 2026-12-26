"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { type ApiError, isInvalid, isNotFound, isUnanswered } from "@/lib/api/error";
import { postArticle } from "@/lib/api/mutations";
import { LIST_PATH } from "@/lib/conditions";
import { EMPTY_DRAFT, isSame, newPostKey } from "@/lib/draft";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useDraft } from "../draft-provider";
import { Main } from "../main";
import { useNotify } from "../notice-provider";
import { PageTitle } from "../page-title";
import { ArticleForm } from "./article-form";
import { EditorHead } from "./editor-head";
import { Stopped } from "./stopped";

const UNSURE = "公開できたか、分かりません";

type NewArticleProps = {
  /** 編集している間に消された記事の番号。その書きかけを、新しい記事として公開する */
  deleted?: string;
};

/** 新しい記事を書いて、公開する画面。 */
export function NewArticle({ deleted }: NewArticleProps) {
  const { store, writing } = useDraft(deleted ?? "new");
  const { written, replaced, saved, sending, refusal, published, watched } = writing;
  const draft = written?.draft ?? EMPTY_DRAFT;
  const post = written?.post;
  const rewritten = post && !isSame(post.draft, draft);
  const router = useRouter();
  const client = useQueryClient();
  const notify = useNotify();

  useEffect(() => {
    if (published) router.replace(`/articles/${published}`);
  }, [published, router]);

  async function publish() {
    // 公開できたか分からないまま、書き直してもいなければ、同じものとして送り直す
    const sent = post && !rewritten ? post : { key: newPostKey(), draft };
    // 続けて書く人のために、著者の名前だけを残す
    const next = deleted ? undefined : { draft: { ...EMPTY_DRAFT, author: draft.author } };
    const done = await store.publish(
      draft,
      async (revise) => {
        revise({ ...written, draft, post: sent });
        try {
          return (await postArticle(draft, sent.key)).id;
        } catch (error) {
          if (isInvalid(error as ApiError)) revise({ ...written, draft, post: undefined });
          throw error;
        } finally {
          // 返事が届かなくても、公開できていることがある
          void client.invalidateQueries();
        }
      },
      next,
    );
    if (done) return notify("公開しました");

    const { watched, written: left } = store.read();
    if (watched) return;
    notify(`${left?.post ? UNSURE : "公開できませんでした"}。書きかけは残っています。`, {
      href: `/articles/${deleted ? `${deleted}/edit` : "new"}`,
      name: `${deleted ? "編集する" : "書く"}画面を開く`,
    });
  }

  /** 公開できたか分からないままなら、次にすることを伝える。開き直した後でも、書き直した後でも伝える。 */
  function whatToDo() {
    if (!post || (refusal ? !rewritten && !isUnanswered(refusal) : sending)) return undefined;
    const why = refusal?.reason.title ?? "前に公開したときの返事を、受け取れていません";
    return {
      title: UNSURE,
      detail: rewritten
        ? "書き直す前の内容で、もう公開できているかもしれません。一覧を確かめてから、公開してください。"
        : `${why}。そのまま、もう一度公開してください。公開できていたときも、同じ記事が 2 つになることはありません。`,
    };
  }

  const name = deleted ? "記事を編集" : "記事を書く";
  const started = draft.title || draft.content || draft.category || draft.published_at;

  return (
    <Main shape="writing">
      <PageTitle name={name} />
      <EditorHead name={name} note="書きかけは、このブラウザーに自動で残ります。" saved={saved}>
        {!deleted &&
          (replaced ? (
            <Button onClick={() => store.write(replaced)}>消したものを元に戻す</Button>
          ) : (
            started && (
              <Button onClick={() => store.replace()} aria-disabled={sending}>
                すべて消す
              </Button>
            )
          ))}
        <Link href={LIST_PATH} className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`}>
          一覧に戻る
        </Link>
      </EditorHead>
      {deleted && (
        <Stopped
          title="この記事は、削除されています"
          text="変更は保存していません。書いたものは、新しい記事として公開できます。"
        />
      )}
      <ArticleForm
        action={deleted ? "republish" : "publish"}
        draft={draft}
        ready={watched}
        onChange={(changes) => store.write({ draft: { ...draft, ...changes }, post })}
        refusal={isNotFound(refusal) ? undefined : refusal} // 消されていることは、上の枠で伝えた
        unsure={whatToDo()}
        sending={sending}
        onSubmit={publish}
      />
    </Main>
  );
}
