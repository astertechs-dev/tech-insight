import type { ReactNode } from "react";
import type { Matches } from "@/lib/api/queries";
import { HitRow } from "./hit-row";

type MatchedArticlesProps = {
  matches: Matches;
  /** 記事のあとに置くもの */
  children: ReactNode;
};

/** 語を含む記事を並べる。 */
export function MatchedArticles({ matches, children }: MatchedArticlesProps) {
  return (
    <>
      <ol className="mt-3">
        {matches.items.map((hit) => (
          <HitRow key={hit.article.id} hit={hit} conditions={matches.conditions} />
        ))}
      </ol>
      {children}
    </>
  );
}
