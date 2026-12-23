"use client";

import { usePathname } from "next/navigation";
import { articleIn, type Conditions, hrefWith } from "@/lib/conditions";

/** 一覧の 1 行。題名のリンクを行全体に広げるので、どこを押しても記事が開く。開いている行には枠が付く */
export const ROW_CLASSES =
  "group relative isolate before:absolute before:inset-0 before:-z-10 before:rounded-card hover:before:bg-hover data-open:before:bg-panel data-open:before:inset-ring data-open:before:inset-ring-line-strong";

/** その記事のリンクの id。記事を閉じたときに、ここへ戻る */
export const articleLinkId = (id: number) => `article-${id}`;

/**
 * 一覧の記事を、一覧の横に開くリンクを作る。
 *
 * @param conditions 記事を並べたときの条件。開いたあとも、同じ一覧を横に残す
 */
export function useArticleLink(id: number, conditions: Conditions) {
  const open = articleIn(usePathname()) === id;
  return {
    /** 開いているか。行に付けると、見た目が変わる */
    open: open || undefined,
    link: {
      id: articleLinkId(id),
      href: hrefWith(conditions, { article: id }),
      "aria-current": open ? ("page" as const) : undefined,
    },
  };
}
