"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
import { BUTTON_CLASSES, LOOK_CLASSES } from "../button";
import { SwitchLink } from "../switch-link";
import type { Option } from "./options";

/**
 * 押すと開く選択肢の一覧。棒の長さで、件数を見比べられる。
 *
 * `<details>` なので、JavaScript が動く前でも、開いて選べる。
 */
export function FilterMenu({ label, options }: { label: string; options: Option[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const most = Math.max(1, ...options.map(({ count }) => count));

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

  if (options.length === 0) return null;

  return (
    <details
      ref={menu}
      onKeyDown={(event) => event.key === "Escape" && close()}
      className="group @lg:relative"
    >
      <summary
        className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} cursor-pointer px-3.5 [&::-webkit-details-marker]:hidden`}
      >
        {label}
        <ChevronDown size={16} aria-hidden className="text-ink-faint group-open:rotate-180" />
      </summary>
      {/* 余白やスクロールバーを押すと、現在地は、押したところを囲む要素に移る。tabIndex で、一覧の中に留める */}
      <ul
        tabIndex={-1}
        className="absolute inset-x-0 z-10 mt-1.5 max-h-80 overflow-y-auto rounded-card bg-popover p-1.5 shadow-popover inset-ring inset-ring-line-strong @lg:right-auto @lg:w-72"
      >
        {options.map(({ name, count, chosen, href }) => (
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
