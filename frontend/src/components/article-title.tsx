import type { ComponentProps } from "react";
import { languageOf, type MarkedText, splitTitle } from "@/lib/article";
import { Marked } from "./marked";
import { SwitchLink } from "./switch-link";

const LOOKS = {
  /** 記事の画面の題名 */
  page: { main: "text-title", sub: "mt-2 text-subtitle" },
  /** 質問にいちばん近い記事 */
  first: { main: "text-first", sub: "mt-1 text-deck" },
  /** 一覧の 1 行 */
  row: { main: "text-row", sub: "text-body font-normal" },
};

type ArticleTitleProps = {
  /** 見出しの深さ */
  as: "h1" | "h3" | "h4";
  title: MarkedText;
  look?: keyof typeof LOOKS;
  id?: string;
  /** 記事を開くリンク。`ROW_CLASSES` の付いた行全体に広がる */
  link?: ComponentProps<typeof SwitchLink>;
};

/** 記事の題名。「主題: 副題」の形なら、副題を小さくして、次の行に置く。 */
export function ArticleTitle({ as: Heading, title, look = "row", id, link }: ArticleTitleProps) {
  const [main, sub] = splitTitle(title);
  const parts = (
    <>
      <span className="decoration-1 underline-offset-3 group-hover:underline">
        <Marked text={main} />
      </span>
      {sub && (
        <>
          <span className="sr-only">: </span>
          <span className={`block text-ink-muted ${LOOKS[look].sub}`}>
            <Marked text={sub} />
          </span>
        </>
      )}
    </>
  );

  return (
    <Heading id={id} lang={languageOf(title)} className={`wrap-anywhere ${LOOKS[look].main}`}>
      {link ? (
        <SwitchLink
          {...link}
          className="outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus"
        >
          {parts}
        </SwitchLink>
      ) : (
        parts
      )}
    </Heading>
  );
}
