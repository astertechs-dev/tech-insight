import type { Listing, Ranking } from "@/lib/api/queries";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";
import { lastPageOf } from "./pages";

type WayOutProps = {
  articles: Listing | Ranking;
  conditions: Conditions;
  /** 押したあとに呼ぶ */
  onMove: () => void;
};

/** 見せる記事がないときに、記事のあるところへ案内する。 */
export function WayOut({ articles, conditions, onMove }: WayOutProps) {
  const { kind, total } = articles;
  // 質問したときは、結論のところに、絞り込みを外すリンクがある
  if (total === 0 && (kind === "ranking" || chosenFilters(conditions).length === 0)) return null;

  const [name, changes] =
    total > 0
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
