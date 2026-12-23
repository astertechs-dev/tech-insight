import type { MouseEvent } from "react";

/**
 * 画面の中へのリンク（`#…`）を押したときに、URL を変えずに、その先へ移る。
 *
 * ブラウザーに任せると、URL に # の付いた履歴が残る。そこへ「戻る」と、URL だけが戻り、画面は変わらない。
 * Next.js は、自分で作っていない履歴を無視するため。
 */
export function jump(event: MouseEvent<HTMLElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!link) return;

  event.preventDefault(); // 行き先がなくても、履歴は増やさない
  const target = targetOf(link.hash.slice(1));
  if (!target) return;
  if (target.tabIndex < 0) target.tabIndex = -1; // 現在地を移せるようにする
  target.focus({ preventScroll: true });
  target.scrollIntoView();
}

/** `#` の後ろが指すもの。日本語の id は、URL の中では % の付いた形になっている。 */
function targetOf(fragment: string) {
  const target = document.getElementById(fragment);
  if (target) return target;
  try {
    return document.getElementById(decodeURIComponent(fragment));
  } catch {
    return null; // % の後ろが正しくない
  }
}
