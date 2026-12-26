"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, type ReactNode, use, useCallback, useState } from "react";
import { Button } from "./button";
import { KeepPlace } from "./keep-place";

/** お知らせに添えるもの */
export type NoticeExtras = {
  /** うまくいかなかったことを伝えているか */
  failed?: boolean;
  /** 続きをする画面へのリンク */
  link?: { href: string; name: string };
  /** その場でできること */
  action?: {
    name: string;
    /** 押してから終わるまでの、ボタンの名前 */
    doing: string;
    /** 終わったら、うまくいかなくても、次のお知らせで伝える */
    run: () => void;
  };
};

type Notice = NoticeExtras & {
  text: string;
  /** `action` を始めて、終わるのを待っているか */
  running?: boolean;
  /** 見せている画面。まだ見せていなければ、ない */
  path?: string;
  /** 伝えた後に、ほかの画面へ移ったか */
  moved?: boolean;
};

type Notify = (text: string, extras?: NoticeExtras) => void;

const NoticeContext = createContext<Notify>(() => {});

/** 終わったことや、うまくいかなかったことを、画面の下で伝える関数を答える。 */
export const useNotify = () => use(NoticeContext);

/** お知らせの置き場所。伝えてから画面を移っても残るように、どの画面よりも外に置く。 */
export function NoticeProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [notice, setNotice] = useState<Notice>();
  const notify = useCallback<Notify>((text, extras) => setNotice({ ...extras, text }), []);
  const close = () => setNotice(undefined);

  function run(notice: Notice) {
    setNotice({ ...notice, running: true });
    notice.action?.run();
  }

  // 読む前に消えないように、時間では消さない。
  // 保存や削除が終わると、たいていはすぐに画面を移るので、移った先でも見せ、そこを離れたら消す
  if (notice && notice.path !== path) {
    setNotice(notice.moved ? undefined : { ...notice, path, moved: notice.path !== undefined });
  }

  const Icon = notice?.failed ? CircleAlert : CircleCheck;
  return (
    <NoticeContext value={notify}>
      <KeepPlace
        role="region"
        aria-label="お知らせ"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex max-h-dvh justify-center p-4"
      >
        <div
          className={
            notice
              ? "pointer-events-auto grid min-w-0 grid-flow-col items-center gap-3 overflow-y-auto rounded-card bg-popover p-1.5 pl-4 text-ui shadow-popover inset-ring inset-ring-line-strong transition"
              : "opacity-0 motion-safe:translate-y-2"
          }
        >
          {notice && (
            <Icon
              size={18}
              aria-hidden
              className={`flex-none ${notice.failed ? "text-danger" : "text-ink-muted"}`}
            />
          )}
          {/* 文と、続けてできることだけを読み上げる。先に置いておかないと、読み上げられないことがある */}
          <p aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {notice && (
              <span>
                {notice.text}
                {notice.link && (
                  <Link
                    href={notice.link.href}
                    onClick={close}
                    className="inline-block font-bold underline underline-offset-3"
                  >
                    {notice.link.name}
                  </Link>
                )}
              </span>
            )}
            {notice?.action && (
              <Button onClick={() => run(notice)} aria-disabled={notice.running}>
                {notice.running ? notice.action.doing : notice.action.name}
              </Button>
            )}
          </p>
          {notice && (
            <Button
              look="quiet"
              square
              onClick={close}
              aria-label="お知らせを閉じる"
              title="お知らせを閉じる"
            >
              <X size={18} aria-hidden />
            </Button>
          )}
        </div>
      </KeepPlace>
      {children}
    </NoticeContext>
  );
}
