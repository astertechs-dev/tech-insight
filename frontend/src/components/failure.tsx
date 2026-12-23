"use client";

import { CircleAlert } from "lucide-react";
import type { Reason } from "@/lib/api/error";
import { Button } from "./button";
import { useKeepPlace } from "./keep-place";

type FailureProps = {
  reason: Pick<Reason, "title" | "detail">;
  onRetry: () => void;
  /** 試している間は、続けて押しても何もしない */
  retrying?: boolean;
  className?: string;
};

/**
 * うまくいかなかった理由と、次にすることを伝える。
 *
 * うまくいくとボタンごと消えるので、外側の要素に `tabIndex={-1}` を付けておく（`useKeepPlace`）。
 */
export function Failure({ reason, onRetry, retrying = false, className = "" }: FailureProps) {
  const place = useKeepPlace<HTMLElement>();

  return (
    <section
      ref={place}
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
      <Button onClick={retrying ? undefined : onRetry} aria-disabled={retrying}>
        {retrying ? "試しています…" : "もう一度試す"}
      </Button>
    </section>
  );
}
