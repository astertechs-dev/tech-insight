import { Fragment, type ReactNode } from "react";
import type { ArticleSummary } from "@/lib/api/schema";
import { dateOf } from "@/lib/article";

type ArticleFactsProps = {
  article: Pick<ArticleSummary, "category" | "author" | "published_at">;
  /** 見出しなどで分かるので、カテゴリを省くか */
  withoutCategory?: boolean;
  className?: string;
  /** 続けて並べるもの */
  children?: ReactNode;
};

/** 記事のカテゴリ、著者、公開した日。題名の近くに、文字だけで 1 行に並べる。 */
export function ArticleFacts({
  article,
  withoutCategory,
  className = "",
  children,
}: ArticleFactsProps) {
  const { category, author, published_at } = article;
  const names = withoutCategory ? [author] : [category, author];
  return (
    <div className={`text-data wrap-anywhere text-ink-faint ${className}`}>
      {names.map((name, i) => (
        <Fragment key={i}>
          <span>{name}</span>
          <Dot />
        </Fragment>
      ))}
      <time dateTime={published_at} className="whitespace-nowrap tabular-nums">
        {dateOf(published_at)}
      </time>
      {children}
    </div>
  );
}

export function Dot() {
  return (
    <>
      {/* 空白は点の外に置く。点と一緒に隠すと、前後の言葉がつながって読み上げられる */}{" "}
      <span aria-hidden>・</span>{" "}
    </>
  );
}
