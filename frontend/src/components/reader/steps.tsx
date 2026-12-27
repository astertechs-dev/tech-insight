import type { ReactNode } from "react";
import { SwitchLink } from "../switch-link";
import type { Spot } from "./spot";

/** 一覧の、前後の記事へ移るリンク。 */
export function Steps({ spot }: { spot: Spot | undefined }) {
  if (!spot || (!spot.previous && !spot.next)) return null;
  return (
    <nav aria-label="前後の記事" className="flex flex-wrap items-center gap-x-5 text-ui">
      <Step href={spot.previous} shortcut="ArrowLeft">
        <span aria-hidden>← </span>前の記事
      </Step>
      <Step href={spot.next} shortcut="ArrowRight">
        次の記事<span aria-hidden> →</span>
      </Step>
      <span className="text-data text-ink-faint max-beside:hidden">
        一覧では ↑ ↓ キーでも移れます
      </span>
    </nav>
  );
}

type StepProps = {
  /** なければ、移れないことが分かるように薄くする */
  href: string | undefined;
  /** 近道のキー */
  shortcut: string;
  children: ReactNode;
};

const STEP_CLASSES = "inline-flex min-h-control items-center whitespace-pre";

function Step({ href, shortcut, children }: StepProps) {
  return href ? (
    <SwitchLink
      href={href}
      aria-keyshortcuts={shortcut}
      className={`${STEP_CLASSES} underline-offset-3 hover:underline`}
    >
      {children}
    </SwitchLink>
  ) : (
    <span aria-hidden aria-disabled className={`${STEP_CLASSES} opacity-35`}>
      {children}
    </span>
  );
}
