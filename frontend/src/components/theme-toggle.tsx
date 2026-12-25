"use client";

import { Cloud, Moon, Sun } from "lucide-react";
import { oppositeTheme, parseTheme, THEME_COOKIE } from "@/lib/theme";

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

function toggleTheme() {
  const { dataset } = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const next = oppositeTheme(parseTheme(dataset.theme), system);

  if (next) dataset.theme = next;
  else delete dataset.theme;
  document.cookie = `${THEME_COOKIE}=${next ?? ""}; path=/; max-age=${next ? YEAR_IN_SECONDS : 0}; samesite=lax`;
}

/** つまみの動きと、中の絵の入れ替わりをそろえる。動きを減らす設定なら、すぐに切り替える */
const MOVE_CLASSES = "transition duration-300 ease-out motion-reduce:transition-none";

/**
 * 配色を切り替えるスイッチ。明るい配色では太陽が左に、暗い配色では月が右にある。
 *
 * 何も選んでいないときの配色は、サーバーには分からない。見た目は、すべて CSS で決める。
 */
export function ThemeToggle() {
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="明るい配色と暗い配色を切り替える"
      title="配色を切り替える"
      className="group flex min-h-control flex-none items-center"
    >
      <span
        aria-hidden
        className={`relative block h-7 w-13 rounded-full bg-sky inset-ring inset-ring-line-strong group-hover:inset-ring-ink-faint ${MOVE_CLASSES}`}
      >
        <Cloud
          size={13}
          className={`absolute top-2 right-2 fill-current text-cloud dark:translate-x-1 dark:opacity-0 ${MOVE_CLASSES}`}
        />
        <span
          className={`absolute inset-0 -translate-x-1 text-cloud opacity-0 dark:translate-x-0 dark:opacity-100 ${MOVE_CLASSES}`}
        >
          <span className="absolute top-2 left-2.5 size-0.5 rounded-full bg-current" />
          <span className="absolute top-3 left-4.5 size-1 rounded-full bg-current" />
          <span className="absolute top-4.5 left-3 size-0.75 rounded-full bg-current" />
        </span>
        {/* 高コントラストでは、外側の枠が本物の線になる。その太さの分だけ、位置を戻す */}
        <span
          data-knob
          className={`absolute top-0.75 left-0.75 grid size-5.5 place-items-center rounded-full bg-knob text-on-knob shadow-box dark:translate-x-6 forced-colors:top-0.5 forced-colors:left-0.5 forced-colors:border ${MOVE_CLASSES}`}
        >
          <Sun
            size={14}
            strokeWidth={2.5}
            className={`col-start-1 row-start-1 dark:scale-0 dark:rotate-90 ${MOVE_CLASSES}`}
          />
          <Moon
            size={14}
            strokeWidth={2.5}
            className={`col-start-1 row-start-1 scale-0 -rotate-90 dark:scale-100 dark:rotate-0 ${MOVE_CLASSES}`}
          />
        </span>
      </span>
    </button>
  );
}
