"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type ApiError, isConflict, isNotFound } from "@/lib/api/error";
import { putArticle } from "@/lib/api/mutations";
import { articleQuery } from "@/lib/api/queries";
import type { ArticleUpdate } from "@/lib/api/schema";
import { editHref, hrefWith, parseConditions } from "@/lib/conditions";
import { type Draft, draftOf, EMPTY_DRAFT, isSame, toUpdate, type Written } from "@/lib/draft";
import { clashesIn, type Edited, merge, rewrite, settle } from "@/lib/merge";
import { Answer, useAnswer } from "../answer";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useDraft } from "../draft-provider";
import { KeepPlace } from "../keep-place";
import { Main } from "../main";
import { useNotify } from "../notice-provider";
import { PageTitle } from "../page-title";
import { ArticleForm } from "./article-form";
import { Clashes } from "./clashes";
import { EditorHead } from "./editor-head";
import { NewArticle } from "./new-article";

/** 公開した記事を編集する画面。 */
export function EditArticle({ id }: { id: number }) {
  const { refusal } = useDraft(String(id)).writing;
  // 保存しようとして、消されていると分かったら、書いたものを、新しい記事として公開してもらう
  const [deleted, setDeleted] = useState(false);
  if (!deleted && isNotFound(refusal)) setDeleted(true);
  return deleted ? <NewArticle deleted={String(id)} /> : <Editor id={id} />;
}

function Editor({ id }: { id: number }) {
  const { store, writing } = useDraft(String(id));
  const { written, replaced, saved, sending, refusal, published, watched } = writing;
  const router = useRouter();
  const client = useQueryClient();
  const notify = useNotify();
  const conditions = parseConditions(Object.fromEntries(useSearchParams()));
  const back = hrefWith(conditions, { article: id });
  const heading = useRef<HTMLHeadingElement>(null);

  // 書いている途中で本文が変わると、カーソルの場所がずれる。
  // 書き始めてから、保存するか取り消すまでは、ほかの人の更新を受け取らず、届いても取り込まない
  const [writingNow, setWritingNow] = useState(false);
  const query = {
    ...articleQuery(id),
    refetchOnWindowFocus: !writingNow,
    refetchOnReconnect: !writingNow,
  };
  const { data: latest } = useAnswer(query);
  // 送ってから記事が開くまでも、画面に出ているものを変えない
  const [opened, setOpened] = useState(latest);
  if (opened !== latest && !sending && !writingNow) setOpened(latest);

  const edited = resume(written, opened);
  const article = edited?.base.article;
  const draft = edited?.draft ?? EMPTY_DRAFT;
  const clashes = edited ? clashesIn(edited) : [];
  const changed = article !== undefined && !isSame(draft, draftOf(article));

  useEffect(() => {
    if (published) router.replace(back);
  }, [published, router, back]);

  function change(changes: Partial<Draft>) {
    const next = rewrite(edited!, { ...draft, ...changes });
    setWritingNow(true);
    store.write(isSame(next.draft, draftOf(article!)) ? undefined : next);
  }

  function cancel() {
    setWritingNow(false);
    store.replace();
  }

  async function save() {
    let notice = "保存しました";
    setWritingNow(false);
    const done = await store.publish(draft, async (revise) => {
      try {
        await send(draft, article!);
      } catch (error) {
        if (!isConflict(error as ApiError)) throw error;
        const latest = await client.fetchQuery({ ...articleQuery(id), staleTime: 0 });
        // 見せたところは、上書きすると決めて押している。見せた後の変更とだけ合わせる
        const again = merge({ draft, base: { article: article!, unsettled: [] } }, latest);
        if (again.base.unsettled.length) return again;
        revise(again.draft);
        await send(again.draft, latest);
        notice = "保存しました。ほかの人が先に保存した変更も、残しています。";
      } finally {
        void client.invalidateQueries();
      }
      return id;
    });
    if (done) return notify(notice);

    const { watched, refusal } = store.read();
    if (watched) return;
    const reason = isNotFound(refusal)
      ? "保存する前に、記事が削除されていました。"
      : "保存できませんでした。";
    notify(`${reason}変更は残っています。`, {
      href: editHref({ ...conditions, article: id }),
      name: "編集する画面を開く",
    });
  }

  async function send(draft: Draft, article: ArticleUpdate) {
    const update = toUpdate(draft, article);
    if (!update) return;
    const saved = await putArticle(id, update);
    client.setQueryData(articleQuery(id).queryKey, saved);
  }

  return (
    <Main shape="writing">
      <PageTitle name={article ? `「${article.title}」を編集` : "記事を編集"} />
      <EditorHead
        name="記事を編集"
        heading={heading}
        note={
          changed
            ? "保存していない変更があります。このブラウザーに残っています。"
            : "書きかけは、このブラウザーに自動で残ります。"
        }
        saved={saved}
      >
        {changed && replaced && (
          <Button onClick={() => store.write(replaced)} aria-disabled={sending}>
            合わせる前に戻す
          </Button>
        )}
        {changed ? (
          <Button onClick={cancel} aria-disabled={sending}>
            変更を取り消す
          </Button>
        ) : (
          replaced && (
            <Button onClick={() => store.write(replaced)} aria-disabled={sending}>
              取り消した変更を元に戻す
            </Button>
          )
        )}
        <Link href={back} className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`}>
          記事に戻る
        </Link>
      </EditorHead>
      <KeepPlace to={heading}>
        {clashes.length > 0 && (
          <Clashes
            key={article?.version}
            clashes={clashes}
            locked={sending}
            onSettle={(settled, choose) => store.replace(settle(edited!, settled, choose))}
          />
        )}
      </KeepPlace>
      <Answer query={query}>
        {() => (
          <ArticleForm
            action={clashes.length ? "overwrite" : "save"}
            draft={draft}
            ready={watched && opened !== undefined}
            onChange={change}
            refusal={refusal}
            sending={sending}
            onSubmit={save}
          />
        )}
      </Answer>
    </Main>
  );
}

/**
 * 書きかけの続きを開く。書き始めた後で記事が変わっていたら、合わせる。書きかけがなければ、今の記事を開く。
 *
 * @param article 今の記事。届くまでは、変わっていないものとする
 */
function resume(written?: Written, article?: ArticleUpdate): Edited | undefined {
  const base = written?.base ?? (article && { article, unsettled: [] });
  if (!base) return undefined;
  const edited = { draft: written?.draft ?? draftOf(base.article), base };
  return article && article.version > base.article.version ? merge(edited, article) : edited;
}
