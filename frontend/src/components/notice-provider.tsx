"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isExploring, LIST_PATH } from "@/lib/conditions";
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

type Notice = {
  /** 伝えるたびに新しくする。前と同じ文でも、空けてあった枠に入るので、読み上げられる */
  id: number;
  /** 伝えること。空けてある枠には、まだない */
  message?: Message;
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
  const [notices, setNotices] = useState<Notice[]>([{ id: 0 }]);
  const cards = useRef<HTMLDivElement>(null);
  const notify = useCallback<Notify>(
    (text, extras) =>
      // 前のお知らせとは入れ替える。元に戻している途中のものは、終わったことを伝えるまで残す
      setNotices((notices) =>
        told(
          notices.filter(({ message, running }) => !message || running),
          { ...extras, text },
        ),
      ),
    [],
  );

  const close = ({ id }: Notice) =>
    setNotices((notices) => notices.filter((notice) => notice.id !== id));

  async function start({ id }: Notice, undo: Undo) {
    setNotices((notices) =>
      notices.map((notice) => (notice.id === id ? { ...notice, running: true } : notice)),
    );
    const message = await undo();
    setNotices((notices) =>
      notices.some((notice) => notice.id === id)
        ? notices.map((notice) => (notice.id === id ? { id, message } : notice))
        : told(notices, message),
    );
  }

  // 読む前に消えないように、時間では消さない。
  // 保存や削除が終わると、たいていはすぐに画面を移るので、移った先でも見せ、そこを離れたら消す
  if (notices.some((notice) => notice.message && notice.path !== placeOf(notice, path))) {
    setNotices(
      notices.flatMap((notice) => {
        const place = placeOf(notice, path);
        if (!notice.message || notice.path === place) return notice;
        return notice.moved ? [] : { ...notice, path: place, moved: notice.path !== undefined };
      }),
    );
  }

  // 伝えた直後に画面を送る部品も、空ける高さが分かるように、描く前に測る
  useLayoutEffect(() => reserve(cards.current!), [notices]);

  return (
    <NoticeContext value={notify}>
      <KeepPlace
        role="region"
        aria-label="お知らせ"
        // 一覧の下に留めた質問の欄には重ねない。左右に並べた画面では、記事の側に出す
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex max-h-dvh flex-col p-4 beside:has-[~main_[data-list]]:left-100 wide:has-[~main_[data-list]]:left-120 max-beside:roomy:has-[~main_[data-list=always]]:pb-24"
      >
        <div ref={cards} className="flex min-h-0 flex-col items-center gap-2">
          {notices.map((notice) => (
            <Card key={notice.id} notice={notice} onUndo={start} onClose={close} />
          ))}
        </div>
      </KeepPlace>
      {children}
    </NoticeContext>
  );
}

/**
 * お知らせの後ろに何も残らないように、ふさぐ高さを測り、ほかの部品がその分だけ下を空けられるようにする。
 * 画面の幅が変わって、折り返しが増えたときも、測り直す。
 */
function reserve(cards: HTMLDivElement) {
  const { style } = document.documentElement;
  const measure = () => {
    const height = cards.offsetHeight;
    style.setProperty("--spacing-notice", height ? `calc(${height}px + 2rem)` : null);
  };
  measure();
  const resized = new ResizeObserver(measure);
  resized.observe(cards);
  return () => resized.disconnect();
}

/** 最後に空けてある枠で伝え、次の枠を空けておく。伝えるときに枠から足すと、読み上げられないことがある。 */
function told(notices: Notice[], message: Message): Notice[] {
  const { id } = notices.at(-1)!;
  return [...notices.slice(0, -1), { id, message }, { id: id + 1 }];
}

/** お知らせを見せている画面。元に戻せる間は、続けてほかの記事を選んでも、同じ画面にいるとみなす。 */
const placeOf = ({ message }: Notice, path: string) =>
  message?.undo && isExploring(path) ? LIST_PATH : path;

type CardProps = {
  notice: Notice;
  onUndo: (notice: Notice, undo: Undo) => void;
  onClose: (notice: Notice) => void;
};

function Card({ notice, onUndo, onClose }: CardProps) {
  const modifier = useModifierKey();
  const { message, running } = notice;
  const { text, failed, link, undo } = message ?? {};
  // 記事を書く画面では、このキーは、書いたものを元に戻すのに使う
  const shortcut = isExploring(usePathname()) && !running;
  const Icon = failed ? CircleAlert : CircleCheck;
  return (
    <div
      className={
        message
          ? "pointer-events-auto grid grid-flow-col items-center gap-3 overflow-y-auto rounded-card bg-popover p-1.5 pl-4 text-ui shadow-popover inset-ring inset-ring-line-strong transition"
          : "absolute opacity-0 motion-safe:translate-y-2"
      }
    >
      {message && (
        <Icon
          size={18}
          aria-hidden
          className={`flex-none ${failed ? "text-danger" : "text-ink-muted"}`}
        />
      )}
      {/* 文と、続けてできることだけを読み上げる */}
      <p aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {message && (
          <span>
            {text}
            {link && (
              <Link
                href={link.href}
                onClick={() => onClose(notice)}
                className="inline-block font-bold underline underline-offset-3"
              >
                {link.name}
              </Link>
            )}
          </span>
        )}
        {undo && (
          <Button
            onClick={() => onUndo(notice, undo)}
            aria-disabled={running}
            aria-keyshortcuts={shortcut ? "Control+Z Meta+Z" : undefined}
          >
            {running ? "元に戻しています…" : failed ? "もう一度試す" : "元に戻す"}
          </Button>
        )}
        {undo && shortcut && (
          <span className="hidden text-data text-ink-faint pointer-fine:inline">
            {modifier} + Z
          </span>
        )}
      </p>
      {message && (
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
