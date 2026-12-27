import { type Conditions, hrefWith } from "@/lib/conditions";

/** 一覧の 1 行。`ROW_LINK_CLASSES` のリンクが広がるので、どこを押しても記事が開く。横に開いている記事の行には、色を付ける */
export const ROW_CLASSES =
  "group relative isolate before:absolute before:inset-0 before:-z-10 hover:before:bg-hover active:before:bg-hover beside:data-open:before:bg-opened beside:forced-colors:data-open:border";

/** `ROW_CLASSES` の行に置くリンク。行全体に広がる */
export const ROW_LINK_CLASSES =
  "outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:outline-2 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus";

/** その記事のリンクの id。記事を移ったときに、ここへ現在地を移す */
export const articleLinkId = (id: number) => `article-${id}`;

/** 一覧に並んでいる、記事のリンク。畳んである中のものには、現在地を移せないので除く。 */
export const articleLinksIn = (list: ParentNode) =>
  [...list.querySelectorAll<HTMLElement>('a[id^="article-"]')].filter(
    (link) => !link.closest("details:not([open])"),
  );

/**
 * 一覧の記事を、一覧の横に開くリンクを作る。
 *
 * @param conditions 記事を並べたときの条件。開いたあとも、同じ一覧を横に残す
 */
export const articleLink = (id: number, conditions: Conditions) => ({
  id: articleLinkId(id),
  href: hrefWith(conditions, { article: id }),
  resume: true,
});
