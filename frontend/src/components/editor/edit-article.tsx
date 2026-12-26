"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { type RefObject, useEffect, useRef, useState } from "react";
import { type ApiError, isConflict, isNotFound, isUnanswered } from "@/lib/api/error";
import { putArticle } from "@/lib/api/mutations";
import { articleQuery, getArticle } from "@/lib/api/queries";
import type { ArticleUpdate } from "@/lib/api/schema";
import { editHref, hrefWith, parseConditions } from "@/lib/conditions";
import {
  type Draft,
  draftOf,
  EMPTY_DRAFT,
  isChanged,
  isSame,
  toUpdate,
  type Written,
} from "@/lib/draft";
import { clashesIn, type Edited, merge, rewrite, settle } from "@/lib/merge";
import { Answer, useAnswer } from "../answer";
import { Button, BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { useDraft } from "../draft-provider";
import { KeepPlace } from "../keep-place";
import { Main } from "../main";
import { useNotify } from "../notice-provider";
import { PageTitle } from "../page-title";
import { ScreenLink } from "../screen-link";
import { ArticleForm } from "./article-form";
import { Clashes } from "./clashes";
import { EditorHead } from "./editor-head";
import { NewArticle } from "./new-article";
import { Stopped } from "./stopped";

type EditArticleProps = {
  id: number;
  /** サーバーで尋ねたときに、記事がなかったか */
  missing?: boolean;
};

/** 公開した記事を編集する画面。 */
export function EditArticle({ id, missing }: EditArticleProps) {
  const { written, sending } = useDraft(String(id)).writing;
  const { data, failure } = useAnswer(articleQuery(id));
  // 書いたものがあるのに、記事が消されていたら、新しい記事として公開してもらう。開いたときか、保存しようとしたときに
  // 分かる。元に戻った記事が届いたら、編集の続きに戻す。ただし、公開した返事がないままなら、記事があっても、
  // 二重に公開しないように、その続きから始める
  const gone = !data && (missing || isNotFound(failure));
  const republish = Boolean(written && (written.post || gone));
  // 送っている間は、記事が消えても元に戻っても、送ったときの画面のままにする
  const [republishing, setRepublishing] = useState(republish);
  if (republishing !== republish && !sending) setRepublishing(republish);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <KeepPlace to={heading} className="contents">
      {republishing ? <NewArticle deleted={String(id)} /> : <Editor id={id} heading={heading} />}
    </KeepPlace>
  );
}

type EditorProps = {
  id: number;
  /** 画面の見出しを入れておくところ */
  heading: RefObject<HTMLHeadingElement | null>;
};

function Editor({ id, heading }: EditorProps) {
  const { store, writing } = useDraft(String(id));
  const { written, replaced, saved, sending, published, watched } = writing;
  // 消されていると断られた後でも、この画面に戻ってきたなら、記事は元に戻っている
  const refusal = isNotFound(writing.refusal) ? undefined : writing.refusal;
  const router = useRouter();
  const client = useQueryClient();
  const notify = useNotify();
  const conditions = parseConditions(Object.fromEntries(useSearchParams()));
  const back = hrefWith(conditions, { article: id });

  const query = articleQuery(id);
  const { data: latest } = useAnswer(query);
  // 書いている途中で欄の内容が変わると、カーソルが動く。書いたものがある間は、新しい記事が届いても、
  // 欄に入れない。ほかの人の変更とは、保存するときに合わせる
  const [opened, setOpened] = useState(latest);
  if (opened !== latest && !(opened && written)) setOpened(latest);

  const edited = resume(written, opened);
  const article = edited?.base.article;
  const draft = edited?.draft ?? EMPTY_DRAFT;
  const clashes = edited ? clashesIn(edited) : [];
  const changed = article !== undefined && isChanged(draft, article);
  // ぶつかったところを選び終えたら、その場で保存できるようにする。断られたら、理由の近くのボタンで保存し直す
  const [chosen, setChosen] = useState(false);
  // まだ残っていれば、手で直し終えることもある。そこで枠を出すと、書いている欄から現在地を奪う
  if (chosen && clashes.length > 0) setChosen(false);
  const settled = chosen && clashes.length === 0 && !refusal;

  useEffect(() => {
    if (published) router.replace(back);
  }, [published, router, back]);

  // 保存されている内容が、`latest` で分かるか。送ったものに返事がないときと、ほかのタブで新しい記事に
  // 合わせた後は、分からない
  const known = article && latest && !edited?.base.sent && latest.version >= article.version;

  function change(changes: Partial<Draft>) {
    const next = rewrite(edited!, { ...draft, ...changes });
    // 何も書いていないのと同じになったら、残さない
    store.write(known && isSame(next.draft, draftOf(latest)) ? undefined : next);
  }

  function cancel() {
    setChosen(false);
    store.replace(known ? undefined : rewrite(edited!, draftOf(article!)));
  }

  async function save() {
    let notice = "保存しました";
    const done = await store.publish(draft, async (revise) => {
      // 前に送ったものに返事がなければ、保存できていたかを、先に今の記事で確かめる
      if (!edited!.base.sent) {
        try {
          await send(edited!, revise);
          return id;
        } catch (error) {
          if (!isConflict(error as ApiError)) throw error;
        }
      }
      // `fetchQuery` は、待つ間に画面を離れると受け取るのをやめて、前に受け取った記事を答える
      const latest = await getArticle(id).catch(askAgain);
      client.setQueryData(query.queryKey, latest);
      // 見せたところは、上書きすると決めて押している。見せた後の変更とだけ合わせる
      const again = merge({ draft, base: { ...edited!.base, unsettled: [] } }, latest);
      if (again.base.unsettled.length) return again;
      revise(again);
      await send(again, revise);
      if (!isSame(again.draft, draft)) {
        notice = "保存しました。ほかの人が先に保存した変更も、残しています。";
      }
      return id;
    });
    void client.invalidateQueries(); // 返事が届かなくても、保存できていることがある
    if (done) return notify(notice);

    const { watched, written: left, refusal } = store.read();
    if (watched) return;
    const reason = isNotFound(refusal)
      ? "保存する前に、記事が削除されていました"
      : left?.base?.sent
        ? "保存できたか、分かりません"
        : "保存できませんでした";
    notify(`${reason}。変更は残っています。`, {
      failed: true,
      link: { href: editHref({ ...conditions, article: id }), name: "編集する画面を開く" },
    });
  }

  /** 変えたところがあれば送る。返事がなければ、保存できたか分からないので、送ったものを覚えておく。 */
  async function send({ draft, base }: Edited, revise: (written: Written) => void) {
    const update = toUpdate(draft, base);
    if (!update) return;
    try {
      client.setQueryData(query.queryKey, await putArticle(id, update).catch(askAgain));
    } catch (error) {
      if (isUnanswered(error as ApiError)) {
        revise({ draft, base: { article: base.article, unsettled: [], sent: draft } });
      }
      throw error;
    }
  }

  /** 消されていて断られたなら、前に受け取った記事を忘れて、尋ね直す。その答えで、`EditArticle` が画面を替える。 */
  async function askAgain(error: ApiError): Promise<never> {
    if (isNotFound(error)) await client.resetQueries({ queryKey: query.queryKey });
    throw error;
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
        <ScreenLink href={back} className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-4`}>
          記事に戻る
        </ScreenLink>
      </EditorHead>
      <KeepPlace to={heading}>
        {clashes.length > 0 && (
          <Clashes
            key={article?.version}
            clashes={clashes}
            sending={sending}
            onSettle={(settled, choose) => {
              setChosen(true);
              store.replace(settle(edited!, settled, choose));
            }}
            onSave={save}
          />
        )}
        {settled && (
          <Stopped
            settled
            title="違うところは、すべて決まりました"
            text={
              changed
                ? "まだ保存していません。"
                : "今の記事と同じになったので、保存するものはありません。"
            }
            button={
              changed && (
                <Button look="primary" onClick={save} aria-disabled={sending}>
                  {sending ? "保存しています…" : "保存する"}
                </Button>
              )
            }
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
            // 前に送ったものに返事がなければ、変えたところがなくても、確かめるために送る
            secondary={clashes.length > 0 || settled || !(changed || edited?.base.sent)}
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
  const before = draftOf(base.article);
  const draft = written?.draft ?? before;
  // 消されていた間に、新しい記事として公開しようとしていたら、日時を選んでいないことがある
  const edited = {
    draft: { ...draft, published_at: draft.published_at ?? before.published_at },
    base,
  };
  return article ? merge(edited, article) : edited;
}
