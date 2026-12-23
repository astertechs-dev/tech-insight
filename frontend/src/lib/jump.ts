import type { MouseEvent } from "react";

/** 記事の本文の中の id の前に付ける。画面のほかの部品の id と重ならないようにする。脚注には、はじめから付いている */
export const ID_PREFIX = "user-content-";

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
  const target = targetOf(link);
  if (!target) return;
  if (target.tabIndex < 0) target.tabIndex = -1; // 現在地を移せるようにする
  target.focus({ preventScroll: true });
  target.scrollIntoView();
}

/** リンクが指すもの。`#` と `#top` は、その id がなければ、ブラウザーと同じように先頭を指す。 */
function targetOf(link: HTMLAnchorElement) {
  const fragment = link.hash.slice(1);
  const target =
    document.getElementById(fragment) ?? document.getElementById(decodeOrKeep(fragment));
  if (target) return target;
  const toTop = /^(top)?$/i.test(fragment.replace(ID_PREFIX, ""));
  return toTop ? link.closest<HTMLElement>("article") : null;
}

/** 日本語の id は、URL の中では % の付いた形になっている。 */
function decodeOrKeep(fragment: string) {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment; // % の後ろが正しくない
  }
}
