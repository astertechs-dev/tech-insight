"use client";

import { Check, Copy, type LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

type CopyButtonProps = {
  /** コピーするものの呼び名。例: `コード` */
  what: string;
  /** コピーする文章を作る。押したときに呼ぶ */
  text: () => string;
  icon?: LucideIcon;
  className?: string;
  /** 絵の横に出す文字 */
  children?: ReactNode;
};

/** 押すとコピーし、できたかどうかを、ボタンのすぐ下でしばらく伝える。 */
export function CopyButton({ what, text, icon, className = "", children }: CopyButtonProps) {
  // 続けて押したら、もう一度はじめから伝えるように、同じ結果でも別のものとして持つ
  const [result, setResult] = useState<{ copied: boolean }>();

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 2_000);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      // http で開いていると、clipboard そのものがない
      await navigator.clipboard.writeText(text());
      setResult({ copied: true });
    } catch {
      setResult({ copied: false });
    }
  }

  const name = `${what}をコピー`;
  const Icon = result?.copied ? Check : (icon ?? Copy);
  return (
    <span className="relative flex-none">
      <button
        type="button"
        onClick={copy}
        aria-label={name}
        title={children ? undefined : name}
        className={`flex min-h-8 items-center gap-1.5 rounded-control pointer-coarse:min-h-control ${className}`}
      >
        <Icon size={children ? 15 : 18} aria-hidden />
        {children}
      </button>
      <span
        aria-live="polite"
        className="pointer-events-none absolute top-full right-0 z-10 mt-2 rounded-control bg-popover text-data whitespace-nowrap text-ink shadow-popover not-empty:px-3 not-empty:py-1.5 not-empty:inset-ring not-empty:inset-ring-line-strong"
      >
        {result && `${what}をコピー${result.copied ? "しました" : "できませんでした"}`}
      </span>
    </span>
  );
}
