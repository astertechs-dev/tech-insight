"use client";

import { hashKey, type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type ApiError, isConflict, isNotFound, isUnanswered } from "@/lib/api/error";
import { deleteArticle, restoreArticle } from "@/lib/api/mutations";
import {
  articleQuery,
  type Articles,
  articlesQuery,
  relatedQuery,
  summariesOf,
} from "@/lib/api/queries";
import type { ArticleDetail } from "@/lib/api/schema";
import { articleIn, type Conditions, hrefWith } from "@/lib/conditions";
import { ArticleFacts } from "../article-facts";
import { articleLinkId, articleLinksIn } from "../article-link";
import { ArticleTitle } from "../article-title";
import { Button } from "../button";
import { Failure } from "../failure";
import { lastPageOf } from "../list/pages";
import { type Message, useNotify } from "../notice-provider";
import { LIST_ID } from "../switch-link";
import { changeUrl } from "../travel";

/**
 * 枠を開いた後、触れるのをやめてから、「削除する」を受け付け始めるまでの時間（ミリ秒）。
 *
 * 画面の大きさによっては、押したボタンの真上に「削除する」が開く。同じ場所に続けて触れても、消えないようにする。
 */
const HOLD = 700;

const ALREADY_GONE = "この記事は、すでに削除されています";

type DeleteArticleProps = {
  /** 画面に見えている記事 */
  article: ArticleDetail;
  /** 横に並べた一覧の条件。消した後は、その一覧に戻る */
  conditions: Conditions;
};

type Deleted = {
  id: number;
  /** 消したときに、一覧が隠れていたか。見えていたのなら、もう読んでいるところなので、動かさない */
  covered: boolean;
};

/** 記事を削除するボタン。押すと、どの記事なのかを見せて、もう一度確かめる。 */
export function DeleteArticle({ article, conditions }: DeleteArticleProps) {
  const client = useQueryClient();
  const notify = useNotify();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  // 見せている間にほかの人が更新しても、見せたものと違う内容を消さないように、押したときの記事を取っておく
  const [asked, ask] = useState<ArticleDetail>();
  const [held, setHeld] = useState(false);
  const holding = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<ApiError>();
  const outdated = !!failure && isConflict(failure);

  // 「戻る」でほかの画面へ移っても、一覧の始めの記事なら、この部品は残る。開いたままの枠は、見えなくても、ほかのものを押せなくする。
  // 閉じた記事の行へ現在地を移すより先に、枠を閉じる。
  // 見えている記事の行を押してすぐに枠を開くと、その画面が後から届く。URL は先に変わっているので、「戻る」と見分けられる
  const askedAt = useRef<string>(undefined);
  const opened = conditions.article ?? article.id;
  useLayoutEffect(() => {
    const moved = window.location.href !== askedAt.current;
    if (moved || opened !== article.id) dialog.current?.close();
  }, [conditions, opened, article.id]);

  // 消した記事は、元に戻さなければ、閉じた後で忘れる。見えている間に忘れると、もう一度受け取ろうとする
  const [deleted, setDeleted] = useState<Deleted>();
  const leave = useEffectEvent(() => {
    if (deleted) {
      if (conditions.article === deleted.id) leaveRow(deleted);
      forget(client, deleted.id);
    } else if (asked && failure && !sending) {
      review(failure); // 枠を開いたままなくなると、閉じたことが届かない
    }
  });
  useEffect(() => () => leave(), []);
  // 一覧の始めの記事なら、消して閉じても、横に見えたまま残る。一覧から先になくして、次の記事と入れ替える
  useEffect(() => {
    if (deleted && conditions.article !== deleted.id) {
      leaveRow(deleted);
      void client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "articles" });
    }
  }, [client, deleted, conditions.article]);

  function open() {
    askedAt.current = window.location.href;
    // 開くと、中のはじめのボタンに現在地が移るので、中身を先に描いておく
    flushSync(() => {
      setFailure(undefined);
      hold();
      ask(article);
    });
    dialog.current!.showModal();
    dialog.current!.scrollTop = 0; // 低い画面では、現在地の移ったボタンまで送られるので、題名から見せる
  }

  /** 「削除する」を、しばらく受け付けない。その間に続けて呼ぶと、始めから数え直す。 */
  function hold() {
    setHeld(true);
    clearTimeout(holding.current);
    holding.current = setTimeout(() => setHeld(false), HOLD);
  }

  const close = () => dialog.current?.close();

  /** 断られてから枠を閉じたら、今の記事を見せる。 */
  function review(failure: ApiError) {
    if (isConflict(failure)) {
      if (window.location.href !== askedAt.current) return; // ほかの画面へ移ったので、もう読んでいない
      // 最新の内容は、断られたときに受け取り直している
      const reader = dialog.current?.closest("article");
      reader?.focus({ preventScroll: true });
      reader?.scrollIntoView();
    } else if (isUnanswered(failure)) {
      void askAgain();
    }
  }

  /**
   * 返事がなくても、消えていることがある。記事があるかを尋ね直し、なければ、そう伝えて、前に受け取った内容も見せない。
   * この枠は記事と一緒になくなるので、閉じてから呼ぶ。
   */
  async function askAgain() {
    const { queryKey } = articleQuery(article.id);
    await client.resetQueries({ queryKey });
    // 受け取り直すのは、見えている記事だけ。「戻る」で閉じた記事は、ここで尋ねる
    const state = client.getQueryState(queryKey);
    if (!state || state.status === "pending") await client.prefetchQuery(articleQuery(article.id));
    if (isNotFound(client.getQueryState(queryKey)?.error)) {
      notify(ALREADY_GONE, { undo: () => restore(article.id) });
    }
    // この記事のことは、いま尋ねた。続けて尋ねると、消えていても、その返事が届くまで見え続ける
    const asked = hashKey(queryKey);
    void client.invalidateQueries({ predicate: ({ queryHash }) => queryHash !== asked });
  }

  async function remove({ id, version }: ArticleDetail) {
    let notice = "削除しました";
    setSending(true);
    setDeleted(undefined); // 元に戻してから、また消したときも、一覧を受け取り直す
    try {
      await deleteArticle(id, version);
    } catch (error) {
      if (!isNotFound(error as ApiError)) return report(error as ApiError);
      notice = ALREADY_GONE;
    }

    close();
    notify(notice, { undo: () => restore(id) });
    const covered = document.getElementById(LIST_ID)?.checkVisibility() === false;
    if (dialog.current) {
      setDeleted({ id, covered });
    } else {
      leaveRow({ id, covered });
      forget(client, id);
    }
    returnToList(id);
  }

  /** 消せなかったことを、枠の中で伝える。枠が閉じていれば、お知らせで伝える。 */
  function report(failure: ApiError) {
    const unsure = isUnanswered(failure);
    setSending(false);
    if (dialog.current?.open) setFailure(failure);
    else
      notify(unsure ? `${failure.message}。` : "記事を削除できませんでした。", {
        failed: true,
        link: linkTo(article.id),
      });

    if (!unsure)
      void client.invalidateQueries(); // ほかの人が更新しているか、消していることもある
    else if (!dialog.current?.open) void askAgain();
  }

  /** 消した記事を元に戻す。次の記事と入れ替わる前に戻すと、この部品も残っているので、また消せるようにする。 */
  async function restore(id: number): Promise<Message> {
    try {
      await restoreArticle(id);
      setDeleted(undefined);
      return { text: "元に戻しました。", link: linkTo(id) };
    } catch (error) {
      const failure = error as ApiError;
      const result = isUnanswered(failure) ? "元に戻せたか、分かりません" : "元に戻せませんでした";
      const undo = () => restore(id);
      return { text: `${result}。${failure.message}。`, failed: true, undo };
    } finally {
      setSending(false);
      void client.invalidateQueries(); // 返事が届かなくても、戻っていることがある
    }
  }

  /** 記事を、横に並べた一覧と一緒に開くリンク */
  const linkTo = (id: number) => ({
    href: hrefWith(conditions, { article: id }),
    name: "記事を開く",
  });

  /** 消した記事を閉じて、一覧の続きを見せる。 */
  function returnToList(id: number) {
    const list = client.getQueryData(articlesQuery(conditions).queryKey);
    const page = pageWithout(id, conditions.page, list);
    // 返事を待つ間に、ほかの画面へ移っていることがある
    const { pathname, search } = window.location;
    const opened = articleIn(pathname) === id;
    if (opened || pathname + search === hrefWith(conditions, { article: undefined })) {
      // 履歴を足さずに置き換えて、「戻る」を押しても、消した記事を開かないようにする
      changeUrl("replaceState", hrefWith(conditions, { article: undefined, page }));
    }
    // 選ばずに見ていた記事なら、押したボタンだけが消える。次に見える記事から続けられるようにする。
    // 待つ間に一覧へ戻り、ほかのところで読んだり書いたりしていたら、現在地を動かさない
    const reader = dialog.current?.closest<HTMLElement>("article:focus-within");
    if (!opened) reader?.focus({ preventScroll: true });
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="min-h-control underline-offset-3 hover:underline"
      >
        {sending ? "削除しています…" : "この記事を削除"}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-article`}
        onCancel={(event) => {
          if (sending) event.preventDefault();
        }}
        onClose={({ currentTarget }) => {
          // 閉じたことは、少し遅れて届く。それより先に開き直していれば、中身を残す
          if (currentTarget.open) return;
          ask(undefined);
          if (failure && !sending) review(failure);
        }}
        onClickCapture={() => {
          if (held) hold();
        }}
        className="m-auto w-full max-w-[min(28rem,calc(100%-2rem))] rounded-card bg-popover p-5 text-ink shadow-popover inset-ring inset-ring-line-strong motion-safe:animate-open"
      >
        {asked && (
          <>
            <h1 id={`${id}-name`} className="text-verdict">
              この記事を削除しますか？
            </h1>
            <div id={`${id}-article`}>
              <div className="mt-4 rounded-card bg-panel p-4 inset-ring inset-ring-line">
                <ArticleTitle as="p" title={asked.title} />
                <ArticleFacts article={asked} className="mt-2" />
              </div>
              <p className="mt-4 text-ui text-ink-muted">削除した直後なら、元に戻せます。</p>
            </div>
            {failure && <Failure reason={failure.reason} className="mt-4" />}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {/* 開くと、はじめのボタンに現在地が移る。続けて Enter キーを押しても消えないように、やめるほうを先に置く */}
              {!outdated && (
                <Button onClick={close} aria-disabled={sending}>
                  キャンセル
                </Button>
              )}
              {outdated ? (
                <Button look="primary" onClick={close}>
                  最新の内容を確かめる
                </Button>
              ) : (
                <Button look="danger" onClick={() => remove(asked)} aria-disabled={held || sending}>
                  {sending ? "削除しています…" : "削除する"}
                </Button>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

/** 消した後に見せるページを答える。今のページに、ほかの記事がなければ、その手前の、記事のあるページにする。 */
function pageWithout(id: number, page: number, list: Articles | undefined): number {
  if (!list || summariesOf(list).some((article) => article.id !== id)) return page;
  return Math.max(1, Math.min(page - 1, lastPageOf({ ...list, total: list.total - 1 })));
}

/** 消した記事を、前に受け取ったものから見せないようにする。見えている一覧は、受け取り直す。 */
function forget(client: QueryClient, id: number) {
  client.removeQueries({ type: "inactive" });
  // 隣の記事と入れ替わった直後は、まだ使っていると数えられていることがある
  client.removeQueries({ queryKey: articleQuery(id).queryKey });
  client.removeQueries({ queryKey: relatedQuery(id).queryKey });
  void client.invalidateQueries();
}

/**
 * 記事を閉じると、現在地は一覧の行に戻る。消した記事の行なら、すぐになくなるので、隣の行へ移しておく。
 * 消した記事が一覧になければ、一覧から最後に開いた記事の行に戻っている。
 */
function leaveRow({ id, covered }: Deleted) {
  const links = articleLinksIn(document);
  const at = links.findIndex((link) => link === document.activeElement);
  const link = links[at]?.id === articleLinkId(id) ? (links[at + 1] ?? links[at - 1]) : links[at];
  link?.focus({ preventScroll: true });
  // 開く前と同じ高さに戻しただけでは、お知らせの後ろに隠れていることがある
  if (covered) link?.closest("li")?.scrollIntoView({ block: "nearest" });
}
