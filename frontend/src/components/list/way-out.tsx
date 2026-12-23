import type { Listing } from "@/lib/api/queries";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";
import { lastPageOf } from "./pages";

type WayOutProps = {
  articles: Listing;
  conditions: Conditions;
  /** 押したあとに呼ぶ */
  onMove: () => void;
};

/** 見せる記事がないときに、記事のあるところへ案内する。 */
export function WayOut({ articles, conditions, onMove }: WayOutProps) {
  if (articles.total === 0 && chosenFilters(conditions).length === 0) return null;

  const [name, changes] =
    articles.total > 0
      ? ["最後のページへ", { page: lastPageOf(articles) }]
      : ["絞り込みをすべて外す", NO_FILTERS];
  return (
    <SwitchLink
      href={hrefWith(conditions, changes)}
      onClick={onMove}
      className="inline-flex min-h-control items-center font-bold underline underline-offset-3"
    >
      {name}
    </SwitchLink>
  );
}
