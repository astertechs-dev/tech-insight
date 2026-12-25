import type { Matches } from "@/lib/api/queries";
import { ListRow } from "../list/list-row";

type MatchedArticlesProps = {
  matches: Matches;
  /** 横に開いている記事の番号 */
  opened: number | undefined;
};

/** 語を含む記事を並べる。一致した語を、題名と、その前後の本文で目立たせる。 */
export function MatchedArticles({ matches, opened }: MatchedArticlesProps) {
  return (
    <ol>
      {matches.items.map(({ article, highlight, same_content }) => (
        <ListRow
          key={article.id}
          article={article}
          conditions={matches.conditions}
          opened={article.id === opened}
          title={highlight.title}
          excerpt={highlight.excerpt}
          sameContent={same_content}
        >
          {null}
        </ListRow>
      ))}
    </ol>
  );
}
