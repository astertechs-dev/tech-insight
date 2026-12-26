import { useEffect, useState } from "react";

/** 待っていることを伝えるまでの時間。これより早く届くなら、伝えても、読む前に消える */
export const PATIENCE_MS = 400;

const PLACE_CLASSES = {
  /** 置いたところ。画面の外にあっても、親の中にいる限り、画面の上か下の端に留める */
  here: "sticky top-24 bottom-16 z-10",
  /** 画面の上のほう */
  screen: "fixed inset-x-0 top-24 z-40",
};

type WaitingProps = {
  /** 待っているか */
  active: boolean;
  /** どこに重ねるか */
  place?: keyof typeof PLACE_CLASSES;
  /** 伝えること。例: `探しています…` */
  children: string;
};

/** 前のものを見せたまま次を待つ時間が長くなったら、待っていることを、上に重ねて、読み上げでも伝える。 */
export function Waiting({ active, place = "here", children }: WaitingProps) {
  const late = useLate(active);
  return (
    // 高さを 0 にして、下のものを動かさない。はじめから置いておくのは、中が変わったときに読み上げるため
    <p
      aria-live="polite"
      className={`pointer-events-none flex h-0 justify-center ${PLACE_CLASSES[place]}`}
    >
      {late && (
        <span className="flex h-10 items-center gap-3 rounded-full bg-popover px-4.5 text-ui font-bold text-ink shadow-popover inset-ring inset-ring-line-strong">
          <span aria-hidden className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{ animationDelay: `${i * 200}ms` }}
                className="size-1.75 rounded-full bg-ink-faint motion-safe:animate-pulse"
              />
            ))}
          </span>
          {children}
        </span>
      )}
    </p>
  );
}

/** `active` のまま、`PATIENCE_MS` が過ぎたか。 */
function useLate(active: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [active]);
  return active && late;
}
