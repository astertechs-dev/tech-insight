import type { MouseEvent } from "react";
import { type Conditions, hrefWith } from "@/lib/conditions";
import { useSwitchTo } from "../switch-link";

type BackLinkProps = {
  /** 記事を選ぶ前か。狭い画面では、一覧がすぐ下にあるので、見せない */
  preview: boolean;
  conditions: Conditions;
  /** 一覧へ現在地を移す。一覧と並んでいなければ、`false` を返す */
  onReturn: () => boolean;
};

/**
 * 記事から一覧に戻るリンク。Esc キーでも押せる。
 *
 * 一覧と並んでいれば、記事を開いたまま現在地だけを移す。目で見れば分かるので、キーボードで選んだときだけ見せる。
 */
export function BackLink({ preview, conditions, onReturn }: BackLinkProps) {
  const switchTo = useSwitchTo();
  const href = hrefWith(conditions, { article: undefined });

  function press(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!onReturn() && !preview) switchTo(href);
  }

  return (
    <a
      href={href}
      onClick={press}
      aria-keyshortcuts="Escape"
      className={`-mt-2 mb-1 inline-flex min-h-control items-center text-ui font-bold text-link beside:sr-only beside:focus:not-sr-only ${preview ? "max-beside:hidden" : ""}`}
    >
      <span aria-hidden>←&nbsp;</span>一覧に戻る
    </a>
  );
}
