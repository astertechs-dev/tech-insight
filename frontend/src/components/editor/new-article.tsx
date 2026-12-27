"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { type ApiError, isInvalid, isNotFound, isUnanswered } from "@/lib/api/error";
import { postArticle } from "@/lib/api/mutations";
import { LIST_PATH } from "@/lib/conditions";
import { type Draft, EMPTY_DRAFT, isSame, isStarted, newPostKey } from "@/lib/draft";
import { rewrite } from "@/lib/merge";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useDraft } from "../draft-provider";
import { Main } from "../main";
import { useNotify } from "../notice-provider";
import { PageTitle } from "../page-title";
import { ScreenLink } from "../screen-link";
import { ArticleForm } from "./article-form";
import { EditorHead } from "./editor-head";
import { Stopped } from "./stopped";

const UNSURE = "公開できたか、分かりません";
const SEND_AGAIN =
  "そのまま、もう一度公開してください。公開できていたときも、同じ記事が 2 つになることはありません。";
const LOOK_FIRST =
  "書き直す前の内容で、もう公開できているかもしれません。一覧を確かめてから、公開してください。";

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
  // 書き直す前に送ったもの。返事がないので、もう公開できているかもしれない
  const earlier = post?.sent.filter((sent) => !isSame(sent, draft)) ?? [];
  const router = useRouter();
  const client = useQueryClient();
  const notify = useNotify();

  useEffect(() => {
    if (published) router.replace(`/articles/${published}`);
  }, [published, router]);

  /** 書いたものを残す。消された記事が元に戻ったら、続きを保存できるように、もとにした記事も一緒に残す。 */
  function change(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    const base = written?.base;
    store.write({ ...(base ? rewrite({ draft, base }, next) : { draft: next }), post });
  }

  async function publish() {
    // 同じ番号で送り直せば、公開できていたときも、同じ内容の記事は増えない。内容が違えば、別の記事になる
    const key = post?.key ?? newPostKey();
    const unsure = (...sent: Draft[]) => {
      return { ...written, draft, post: sent.length ? { key, sent } : undefined };
    };
    // 続けて書く人のために、著者の名前だけを残す
    const next = deleted ? undefined : { draft: { ...EMPTY_DRAFT, author: draft.author } };
    const done = await store.publish(
      draft,
      async (revise) => {
        revise(unsure(...earlier, draft));
        try {
          return (await postArticle(draft, key)).id;
        } catch (error) {
          // 間違いがあると断られて、公開できていないと分かるのは、いま送ったものだけ
          if (isInvalid(error as ApiError)) revise(unsure(...earlier));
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
      failed: true,
      link: {
        href: `/articles/${deleted ? `${deleted}/edit` : "new"}`,
        name: `${deleted ? "編集する" : "書く"}画面を開く`,
      },
    });
  }

  /** 公開できたか分からないままなら、次にすることを伝える。開き直した後でも、書き直した後でも伝える。 */
  function whatToDo() {
    if (!post) return undefined;
    const failure = refusal && !isInvalid(refusal) ? refusal : undefined; // 間違いは、その欄のそばで伝える
    const rewritten = earlier.length > 0;
    if (failure && !isUnanswered(failure)) {
      const { title, detail } = failure.reason;
      return { title, detail: rewritten ? detail + LOOK_FIRST : detail };
    }
    const why = failure?.reason.title ?? "前に公開したときの返事を、受け取れていません";
    return { title: UNSURE, detail: `${why}。${rewritten ? LOOK_FIRST : SEND_AGAIN}` };
  }

  const name = deleted ? "記事を編集" : "記事を書く";

  return (
    <Main shape="writing">
      <PageTitle name={name} />
      <EditorHead name={name} note="書きかけは、このブラウザーに自動で残ります。" saved={saved}>
        {!deleted &&
          (replaced ? (
            <Button onClick={() => store.write(replaced)}>消したものを元に戻す</Button>
          ) : (
            isStarted(draft) && (
              <Button onClick={() => store.replace()} aria-disabled={sending}>
                すべて消す
              </Button>
            )
          ))}
        <ScreenLink href={LIST_PATH} className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-4`}>
          一覧に戻る
        </ScreenLink>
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
        onChange={change}
        refusal={isNotFound(refusal) ? undefined : refusal} // 消されていることは、上の枠で伝えた
        unsure={whatToDo()}
        sending={sending}
        onSubmit={publish}
      />
    </Main>
  );
}
