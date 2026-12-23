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
  const target = link && document.getElementById(link.hash.slice(1));
  if (!target) return;

  event.preventDefault();
  if (target.tabIndex < 0) target.tabIndex = -1; // 現在地を移せるようにする
  target.focus({ preventScroll: true });
  target.scrollIntoView();
}
