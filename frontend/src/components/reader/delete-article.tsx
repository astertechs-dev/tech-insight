"use client";

import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { type ApiError, isConflict, isNotFound } from "@/lib/api/error";
import { deleteArticle } from "@/lib/api/mutations";
import type { ArticleDetail } from "@/lib/api/schema";
import { dateOf } from "@/lib/article";
import { articleIn, type Conditions, hrefWith } from "@/lib/conditions";
import { articleLinkId } from "../article-link";
import { ArticleTitle } from "../article-title";
import { Author } from "../author";
import { Button } from "../button";
import { CategoryTag } from "../category";
import { Failure } from "../failure";
import { useNotify } from "../notice-provider";

/**
 * 枠を開いた後、触れるのをやめてから、「削除する」を受け付け始めるまでの時間（ミリ秒）。
 *
 * 画面の大きさによっては、押したボタンの真上に「削除する」が開く。同じ場所に続けて触れても、消えないようにする。
 */
const HOLD = 700;

type DeleteArticleProps = {
  /** 画面に見えている記事 */
  article: ArticleDetail;
  /** 横に並べた一覧の条件。消した後は、その一覧に戻る */
  conditions: Conditions;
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

  useLayoutEffect(() => {
    if (!asked) return;
    dialog.current!.showModal();
    dialog.current!.scrollTop = 0; // 低い画面では、現在地の移ったボタンまで送られるので、題名から見せる
  }, [asked]);

  // 消した記事は、閉じた後で忘れる。見えている間に忘れると、もう一度受け取ろうとする
  const deleted = useRef<number>(undefined);
  useEffect(
    () => () => {
      if (deleted.current) forget(client, deleted.current);
    },
    [client],
  );

  function open() {
    setFailure(undefined);
    hold();
    ask(article);
  }

  /** 「削除する」を、しばらく受け付けない。その間に続けて呼ぶと、始めから数え直す。 */
  function hold() {
    setHeld(true);
    clearTimeout(holding.current);
    holding.current = setTimeout(() => setHeld(false), HOLD);
  }

  const close = () => dialog.current?.close();

  /** 閉じて、記事を始めから見せる。最新の内容は、断られたときに受け取り直している。 */
  function review() {
    close();
    const reader = dialog.current?.closest("article");
    reader?.focus({ preventScroll: true });
    reader?.scrollIntoView();
  }

  async function remove({ id, version }: ArticleDetail) {
    let notice = "削除しました";
    setSending(true);
    try {
      await deleteArticle(id, version);
    } catch (error) {
      if (!isNotFound(error as ApiError)) {
        setSending(false);
        void client.invalidateQueries(); // ほかの人が更新しているか、消えていることもある
        if (dialog.current?.open) setFailure(error as ApiError);
        else
          notify("記事を削除できませんでした。", {
            href: hrefWith(conditions, { article: id }),
            name: "記事を開く",
          });
        return;
      }
      notice = "この記事は、すでに削除されています";
    }

    close();
    notify(notice);
    // 返事を待つ間に、ほかの画面へ移っていることがある
    if (articleIn(window.location.pathname) === id) {
      // 履歴を足さずに置き換えて、「戻る」を押しても、消した記事を開かないようにする
      window.history.replaceState(null, "", hrefWith(conditions, { article: undefined }));
    }
    if (dialog.current) deleted.current = id;
    else forget(client, id);
  }

  return (
    <div className="mt-7 border-t border-line pt-3">
      <Button look="quiet" onClick={open} className="-ml-3.5">
        <Trash2 size={16} aria-hidden />
        この記事を削除
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-article`}
        onCancel={(event) => {
          if (sending) event.preventDefault();
        }}
        onClose={() => ask(undefined)}
        onClickCapture={() => {
          if (held) hold();
        }}
        className="m-auto w-full max-w-[min(28rem,calc(100%-2rem))] rounded-card bg-popover p-5 text-ink shadow-popover inset-ring inset-ring-line-strong"
      >
        {asked && (
          <>
            <h1 id={`${id}-name`} className="text-verdict">
              この記事を削除しますか？
            </h1>
            <div id={`${id}-article`}>
              <div className="mt-4 rounded-card bg-panel p-3.5 inset-ring inset-ring-line">
                <ArticleTitle as="p" title={asked.title} />
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-data text-ink-faint">
                  <span className="flex min-w-0">
                    <CategoryTag name={asked.category} />
                  </span>
                  <Author name={asked.author} />
                  <time dateTime={asked.published_at} className="tabular-nums">
                    {dateOf(asked.published_at).date}
                  </time>
                </div>
              </div>
              <p className="mt-3.5 text-ui text-ink-muted">削除すると、元には戻せません。</p>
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
                <Button look="primary" onClick={review}>
                  最新の内容を確かめる
                </Button>
              ) : (
                <Button
                  look="danger"
                  onClick={() => remove(asked)}
                  aria-disabled={held || sending}
                  className={`transition-opacity ${held ? "opacity-50" : ""}`}
                >
                  {sending ? "削除しています…" : "削除する"}
                </Button>
              )}
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}

/** 消した記事を、前に受け取ったものから見せないようにする。見えている一覧は、受け取り直す。 */
function forget(client: QueryClient, id: number) {
  // 記事を閉じると、現在地は一覧のその行に戻る。行もすぐになくなるので、隣の行へ移しておく
  const rows = [...document.querySelectorAll<HTMLElement>('a[id^="article-"]')];
  const at = rows.findIndex((row) => row.id === articleLinkId(id));
  if (rows[at] === document.activeElement) {
    (rows[at + 1] ?? rows[at - 1])?.focus({ preventScroll: true });
  }
  client.removeQueries({ type: "inactive" });
  void client.invalidateQueries();
}
