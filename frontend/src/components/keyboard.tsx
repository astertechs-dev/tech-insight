"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** 矢印キーや Esc キーに、もともとの働きがあるところ */
const TYPING = "input, textarea, select";
/** 矢印キーで、中を送れるところ */
const SCROLLING = '[tabindex="0"]';
/** Ctrl キーと Enter キーで、新しいタブに開けるところ */
const LINK = "a[href]";
/** Ctrl キーと Z で、書いたものを元に戻すところ。欄の横のボタンを押した後も、続けて戻せる */
const WRITING = "form *";

/** どの画面も、キーボードで操作しやすくする。 */
export function Keyboard() {
  useShortcuts();
  useArrival();
  return null;
}

/**
 * 近道のキーを押すと、そのキーを `aria-keyshortcuts` に書いた部品を、押したことにする。書く欄なら、そこへ移る。
 *
 * 文字のキーは、Ctrl キーか ⌘ キーと組み合わせる。1 文字だけだと、声で入力する人の言葉に反応してしまう。
 */
function useShortcuts() {
  useEffect(() => {
    function press(event: KeyboardEvent) {
      const { ctrlKey, metaKey, altKey, shiftKey, key } = event;
      if (event.defaultPrevented || event.isComposing || altKey || shiftKey) return;
      if (isTaken(event)) return;
      // 確かめる枠を開いている間は、後ろの画面を動かさない
      if (document.querySelector("dialog[open]")) return;

      const name = `${ctrlKey ? "Control+" : ""}${metaKey ? "Meta+" : ""}${key.length === 1 ? key.toUpperCase() : key}`;
      const parts = document.querySelectorAll<HTMLElement>(
        `[aria-keyshortcuts~=${CSS.escape(name)}]`,
      );
      // 狭い画面では、隠している部品がある
      const part = [...parts].find((part) => part.checkVisibility());
      if (!part) return;
      if (part instanceof HTMLInputElement) {
        part.focus();
        if (part !== document.activeElement) return; // 記事を読んでいる間は、一覧と一緒に隠れていることがある
        part.select();
      } else if (!event.repeat) {
        part.click();
      }
      event.preventDefault();
    }
    // 部品がそのキーを使ったかどうかが分かるように、いちばん外側で受け取る
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}

/** そのキーに、もともとの働きがあるところで押したか。 */
function isTaken({ ctrlKey, metaKey, key, target }: KeyboardEvent): boolean {
  if (!(target instanceof Element)) return false;
  if (ctrlKey || metaKey) {
    if (key === "Enter") return target.matches(LINK);
    return key.toLowerCase() === "z" && target.matches(WRITING);
  }
  if (target.matches(TYPING)) return true;
  return key.startsWith("Arrow") && target.closest(SCROLLING) !== null;
}

/** 公開や保存をして記事の画面へ移ると、押したボタンが消えて、現在地がなくなる。続けて読めるように、記事へ移す。 */
function useArrival() {
  const pathname = usePathname();
  const last = useRef(pathname);
  useEffect(() => {
    if (pathname === last.current) return;
    last.current = pathname;
    if (document.activeElement !== document.body) return;
    document.querySelector("article")?.focus({ preventScroll: true });
  }, [pathname]);
}
