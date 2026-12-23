import type { Listing, Ranking } from "@/lib/api/queries";
import { type Conditions, listName } from "@/lib/conditions";
import { FilterBar } from "../filters/filter-bar";
import { Verdict } from "../search/verdict";
import { SortSwitch } from "./sort-switch";

type ListHeaderProps = { articles: Listing | Ranking; conditions: Conditions };

/** 何を並べているかと、並べるものを変える部品。 */
export function ListHeader({ articles, conditions }: ListHeaderProps) {
  const asked = articles.kind === "ranking";

  return (
    <header className={`grid grid-cols-1 gap-4 ${asked ? "mb-4" : "mt-14"}`}>
      {asked ? (
        <Verdict ranking={articles} conditions={conditions} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {/* 質問への答えを待つ間は、今の一覧の呼び名を残す */}
          <h2 className="text-head">{listName({ ...conditions, q: undefined })}</h2>
          <SortSwitch conditions={conditions} />
        </div>
      )}
      <FilterBar facets={articles.facets} conditions={conditions} />
    </header>
  );
}
