"use client";

import { CircleAlert } from "lucide-react";
import type { Reason } from "@/lib/api/error";
import { Button } from "./button";

type FailureProps = {
  reason: Pick<Reason, "title" | "detail">;
  /** 試し直しても変わらない失敗なら、省く */
  onRetry?: () => void;
  /** 試している間は、続けて押しても何もしない */
  retrying?: boolean;
  className?: string;
};

/** うまくいかなかった理由と、次にすることを伝える。 */
export function Failure({ reason, onRetry, retrying = false, className = "" }: FailureProps) {
  return (
    <section
      role="alert"
      className={`flex flex-wrap items-center gap-x-3.5 gap-y-4 rounded-card border border-line p-4.5 ${className}`}
    >
      <span className="grid size-11 flex-none place-items-center rounded-full bg-control text-danger">
        <CircleAlert size={22} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="text-verdict">{reason.title}</h2>
        <p className="mt-1 text-ui text-ink-faint">{reason.detail}</p>
      </div>
      {/* disabled にすると、キーボードで操作している人の現在地が消える */}
      {onRetry && (
        <Button onClick={retrying ? undefined : onRetry} aria-disabled={retrying}>
          {retrying ? "試しています…" : "もう一度試す"}
        </Button>
      )}
    </section>
  );
}
