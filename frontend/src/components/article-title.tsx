import { type MarkedText, splitTitle } from "@/lib/article";
import { Marked } from "./marked";

type ArticleTitleProps = {
  /** 見出しの深さ */
  as: "h3" | "h4";
  title: MarkedText;
  large?: boolean;
};

/** 記事の題名。「主題: 副題」の形なら、副題を小さくして、次の行に置く。 */
export function ArticleTitle({ as: Heading, title, large }: ArticleTitleProps) {
  const [main, sub] = splitTitle(title);

  return (
    <Heading className={`wrap-anywhere ${large ? "text-first" : "text-row"}`}>
      <Marked text={main} />
      {sub && (
        <>
          <span className="sr-only">: </span>
          <span
            className={`block text-ink-muted ${large ? "mt-1 text-deck" : "text-body font-normal"}`}
          >
            <Marked text={sub} />
          </span>
        </>
      )}
    </Heading>
  );
}
