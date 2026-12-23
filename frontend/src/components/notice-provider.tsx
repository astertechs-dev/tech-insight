"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, type ReactNode, use, useCallback, useState } from "react";
import { KeepPlace } from "./keep-place";

type Notice = {
  text: string;
  failed: boolean;
  /** 見せている画面。まだ見せていなければ、ない */
  path?: string;
  /** 伝えた後に、ほかの画面へ移ったか */
  moved?: boolean;
};

type Notify = (text: string, failed?: boolean) => void;

const NoticeContext = createContext<Notify>(() => {});

/** 終わったことや、うまくいかなかったことを、画面の下で伝える関数を答える。 */
export const useNotify = () => use(NoticeContext);

/** お知らせの置き場所。伝えてから画面を移っても残るように、どの画面よりも外に置く。 */
export function NoticeProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [notice, setNotice] = useState<Notice>();
  const notify = useCallback<Notify>((text, failed = false) => setNotice({ text, failed }), []);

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
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4"
      >
        <div
          className={
            notice
              ? "pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-card bg-popover p-1.5 pl-3.5 text-ui shadow-popover inset-ring inset-ring-line-strong transition"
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
          {/* 文字だけを読み上げる。先に置いておかないと、読み上げられないことがある */}
          <p aria-live="polite">{notice?.text}</p>
          {notice && (
            <button
              type="button"
              onClick={() => setNotice(undefined)}
              aria-label="お知らせを閉じる"
              title="お知らせを閉じる"
              className="grid size-control flex-none place-items-center rounded-control text-ink-muted hover:bg-control hover:text-ink"
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
      </KeepPlace>
      {children}
    </NoticeContext>
  );
}
