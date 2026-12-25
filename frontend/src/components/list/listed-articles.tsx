import type { Listing } from "@/lib/api/queries";
import { ListRow } from "./list-row";

type ListedArticlesProps = {
  listing: Listing;
  /** 横に開いている記事の番号 */
  opened: number | undefined;
};

/** 公開した日の順に並べる。 */
export function ListedArticles({ listing, opened }: ListedArticlesProps) {
  return (
    <ol>
      {listing.items.map((article) => (
        <ListRow
          key={article.id}
          as="h2"
          article={article}
          conditions={listing.conditions}
          opened={article.id === opened}
        />
      ))}
    </ol>
  );
}
