"use client";

import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { SummaryButton } from "../summary-button";
import { SwitchLink } from "../switch-link";
import type { Option } from "./options";

type FilterMenuProps = {
  label: string;
  options: Option[];
};

/**
 * 押すと開く選択肢の一覧。棒の長さで、件数を見比べられる。
 *
 * `<details>` なので、JavaScript が動く前でも、開いて選べる。
 */
export function FilterMenu({ label, options }: FilterMenuProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  // 選んでも何も並ばないものは出さない。選んであるものは、外せるように残す
  const shown = options.filter(({ count, chosen }) => count > 0 || chosen);
  const most = Math.max(1, ...shown.map(({ count }) => count));

  useEffect(() => {
    function closeFromOutside(event: Event) {
      if (menu.current && !event.composedPath().includes(menu.current)) menu.current.open = false;
    }
    document.addEventListener("pointerdown", closeFromOutside);
    document.addEventListener("focusin", closeFromOutside);
    return () => {
      document.removeEventListener("pointerdown", closeFromOutside);
      document.removeEventListener("focusin", closeFromOutside);
    };
  }, []);

  /** 閉じて、キーボードで操作している人の現在地を、開く前の場所に戻す。 */
  function close() {
    if (!menu.current) return;
    menu.current.querySelector("summary")?.focus();
    menu.current.open = false;
  }

  if (shown.length === 0) return null;

  return (
    <details
      ref={menu}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !menu.current?.open) return;
        event.preventDefault(); // 開いている記事まで、一緒に閉じないようにする
        close();
      }}
      className="group/details not-open:details-content:hidden @sm:relative"
    >
      <SummaryButton look="quiet">{label}</SummaryButton>
      {/* 余白やスクロールバーを押すと、現在地は、押したところを囲む要素に移る。tabIndex で、一覧の中に留める */}
      <ul
        tabIndex={-1}
        className="absolute inset-x-0 z-15 mt-1.5 max-h-80 overflow-y-auto rounded-card bg-popover p-1.5 shadow-popover inset-ring inset-ring-line-strong motion-safe:animate-open @sm:right-auto @sm:w-68"
      >
        {shown.map(({ name, count, chosen, href }) => (
          <li key={name}>
            <SwitchLink
              href={href}
              onClick={close}
              aria-current={chosen ? "true" : undefined}
              className="flex min-h-control flex-wrap items-center gap-x-2 rounded-control px-2.5 py-1 text-ui hover:bg-hover aria-[current=true]:font-bold"
            >
              <span className="flex min-w-0 flex-auto items-center gap-1.5">
                <span className="truncate">{name}</span>
                {chosen && <Check size={16} aria-hidden className="flex-none" />}
              </span>
              <span className="ml-auto flex min-w-0 items-center gap-2">
                <span aria-hidden className="h-1.25 w-14 rounded-full bg-control">
                  <span
                    style={{ width: `${(count / most) * 100}%` }}
                    className="block h-full rounded-full bg-ink-faint"
                  />
                </span>
                <span className="min-w-18 flex-none text-right text-data text-ink-muted tabular-nums">
                  {count.toLocaleString("ja-JP")} 件
                </span>
              </span>
            </SwitchLink>
          </li>
        ))}
      </ul>
    </details>
  );
}
