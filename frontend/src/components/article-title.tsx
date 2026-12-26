import type { ComponentProps } from "react";
import { languageOf, type MarkedText, splitTitle } from "@/lib/article";
import { ROW_LINK_CLASSES } from "./article-link";
import { Marked } from "./marked";
import { SwitchLink } from "./switch-link";

const TITLE_CLASSES = {
  /** 開いている記事の題名 */
  page: { main: "text-title", sub: "mt-1 text-subtitle" },
  /** はじめの画面の、絵の付いた記事 */
  card: { main: "text-card", sub: "text-ui font-normal" },
  /** 一覧の 1 行 */
  row: { main: "text-row", sub: "text-data font-normal" },
};

type ArticleTitleProps = {
  /** 見出しなら、その深さ */
  as: "h1" | "h2" | "h3" | "h4" | "p";
  title: MarkedText;
  look?: keyof typeof TITLE_CLASSES;
  /** すぐ上の見出しと同じなので、副題を読み上げだけで伝えるか */
  subSpoken?: boolean;
  /** 記事を開くリンク。`relative` の付いた、囲む要素の全体に広がる */
  link?: ComponentProps<typeof SwitchLink>;
};

/** 記事の題名。「主題: 副題」の形なら、副題を小さくして、次の行に置く。 */
export function ArticleTitle({ as: Tag, title, look = "row", subSpoken, link }: ArticleTitleProps) {
  const [main, sub] = splitTitle(title);
  const parts = (
    <>
      <span className="decoration-1 underline-offset-3 group-hover:underline">
        <Marked text={main} />
      </span>
      {sub && (
        <>
          <span className="sr-only">: </span>
          <span
            className={subSpoken ? "sr-only" : `block text-ink-faint ${TITLE_CLASSES[look].sub}`}
          >
            <Marked text={sub} />
          </span>
        </>
      )}
    </>
  );

  return (
    <Tag lang={languageOf(title)} className={`wrap-anywhere ${TITLE_CLASSES[look].main}`}>
      {link ? (
        <SwitchLink {...link} className={ROW_LINK_CLASSES}>
          {parts}
        </SwitchLink>
      ) : (
        parts
      )}
    </Tag>
  );
}
