"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, type ReactNode, use, useCallback, useState } from "react";
import { articleIn, LIST_PATH } from "@/lib/conditions";
import { useModifierKey } from "@/lib/modifier-key";
import { Button } from "./button";
import { KeepPlace } from "./keep-place";

/** したことを元に戻して、次に伝えることを答える。戻せなくても、投げずに、そのことを答える */
type Undo = () => Promise<Message>;

/** お知らせに添えるもの */
export type NoticeExtras = {
  /** うまくいかなかったことを伝えているか */
  failed?: boolean;
  /** 続きをする画面へのリンク */
  link?: { href: string; name: string };
  undo?: Undo;
};

/** お知らせで伝えること */
export type Message = NoticeExtras & { text: string };

type Notice = Message & {
  /** 元に戻し始めて、終わるのを待っているか */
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
  const [notices, setNotices] = useState<Notice[]>([]);
  const notify = useCallback<Notify>(
    (text, extras) => setNotices((notices) => replaced(notices, { ...extras, text })),
    [],
  );

  const close = (closed: Notice) =>
    setNotices((notices) => notices.filter((notice) => notice !== closed));

  async function start(undo: Undo) {
    const isThis = (notice: Notice) => notice.undo === undo;
    setNotices((notices) =>
      notices.map((notice) => (isThis(notice) ? { ...notice, running: true } : notice)),
    );
    const result = await undo();
    setNotices((notices) =>
      notices.some(isThis)
        ? notices.map((notice) => (isThis(notice) ? result : notice))
        : replaced(notices, result),
    );
  }

  // 読む前に消えないように、時間では消さない。
  // 保存や削除が終わると、たいていはすぐに画面を移るので、移った先でも見せ、そこを離れたら消す
  if (notices.some((notice) => notice.path !== placeOf(notice, path))) {
    setNotices(
      notices.flatMap((notice) => {
        const place = placeOf(notice, path);
        if (notice.path === place) return notice;
        return notice.moved ? [] : { ...notice, path: place, moved: notice.path !== undefined };
      }),
    );
  }

  return (
    <NoticeContext value={notify}>
      <KeepPlace
        role="region"
        aria-label="お知らせ"
        // 一覧の下に留めた質問の欄には重ねない。左右に並べた画面では、記事の側に出す
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex max-h-dvh flex-col items-center gap-2 p-4 beside:has-[~main_[data-list]]:left-100 wide:has-[~main_[data-list]]:left-120 max-beside:roomy:has-[~main_[data-list=always]]:pb-24"
      >
        {/* 次に伝えるときのために、空のものも置いておく。伝えるときに置くと、読み上げられないことがある */}
        {[...notices, undefined].map((notice, at) => (
          <Card key={at} notice={notice} onUndo={start} onClose={close} />
        ))}
      </KeepPlace>
      {children}
    </NoticeContext>
  );
}

/** 前のお知らせを、新しいものと入れ替える。元に戻している途中のものは、終わったことを伝えるまで残す。 */
const replaced = (notices: Notice[], next: Notice) => [
  ...notices.filter(({ running }) => running),
  next,
];

/** お知らせを見せている画面。元に戻せる間は、一覧から続けて記事を選んでも、同じ画面にいるとみなす。 */
const placeOf = ({ undo }: Notice, path: string) => (undo && articleIn(path) ? LIST_PATH : path);

type CardProps = {
  notice: Notice | undefined;
  onUndo: (undo: Undo) => void;
  onClose: (notice: Notice) => void;
};

function Card({ notice, onUndo, onClose }: CardProps) {
  const modifier = useModifierKey();
  const { failed, running, undo } = notice ?? {};
  const Icon = failed ? CircleAlert : CircleCheck;
  return (
    <div
      className={
        notice
          ? "pointer-events-auto grid grid-flow-col items-center gap-3 overflow-y-auto rounded-card bg-popover p-1.5 pl-4 text-ui shadow-popover inset-ring inset-ring-line-strong transition"
          : "absolute opacity-0 motion-safe:translate-y-2"
      }
    >
      {notice && (
        <Icon
          size={18}
          aria-hidden
          className={`flex-none ${failed ? "text-danger" : "text-ink-muted"}`}
        />
      )}
      {/* 文と、続けてできることだけを読み上げる */}
      <p aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {notice && (
          <span>
            {notice.text}
            {notice.link && (
              <Link
                href={notice.link.href}
                onClick={() => onClose(notice)}
                className="inline-block font-bold underline underline-offset-3"
              >
                {notice.link.name}
              </Link>
            )}
          </span>
        )}
        {undo && (
          <Button
            onClick={() => onUndo(undo)}
            aria-disabled={running}
            aria-keyshortcuts={running ? undefined : "Control+Z Meta+Z"}
          >
            {running ? "元に戻しています…" : failed ? "もう一度試す" : "元に戻す"}
          </Button>
        )}
        {undo && !running && (
          <span className="hidden text-data text-ink-faint pointer-fine:inline">
            {modifier} + Z
          </span>
        )}
      </p>
      {notice && (
        <Button
          look="quiet"
          square
          onClick={() => onClose(notice)}
          aria-label="お知らせを閉じる"
          title="お知らせを閉じる"
        >
          <X size={18} aria-hidden />
        </Button>
      )}
    </div>
  );
}
