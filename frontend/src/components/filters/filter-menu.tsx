"use client";

import { Check } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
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

  function press(event: KeyboardEvent) {
    if (event.key === "Escape") {
      if (!menu.current!.open) return;
      close();
    } else {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const next = optionFor(event.key, menu.current!);
      if (!next) return;
      menu.current!.open = true;
      next.focus();
    }
    // 記事を閉じたり、隣の記事へ移ったりする近道まで、一緒に動かさない
    event.preventDefault();
  }

  if (shown.length === 0) return null;

  return (
    <details
      ref={menu}
      onKeyDown={press}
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

/** そのキーで移る選択肢。一覧の外では、下の矢印キーで、選んであるものか、始めのものへ移る。端では、そこに留まる。 */
function optionFor(key: string, menu: HTMLElement): HTMLElement | undefined {
  const options = [...menu.querySelectorAll<HTMLElement>("a")];
  const at = options.indexOf(document.activeElement as HTMLElement);
  if (at < 0) {
    if (key !== "ArrowDown") return undefined;
    return options.find((option) => option.matches('[aria-current="true"]')) ?? options[0];
  }
  const last = options.length - 1;
  const to = {
    ArrowUp: Math.max(at - 1, 0),
    ArrowDown: Math.min(at + 1, last),
    // 選んでいる間は、隣の記事へ移る近道として使わせない
    ArrowLeft: at,
    ArrowRight: at,
    Home: 0,
    End: last,
  }[key];
  return to === undefined ? undefined : options[to];
}
