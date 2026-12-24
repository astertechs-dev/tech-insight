import type { Articles } from "@/lib/api/queries";
import { type Conditions, isWhole, listName } from "@/lib/conditions";
import { FilterBar } from "../filters/filter-bar";
import { Verdict } from "../search/verdict";
import { SortSwitch } from "./sort-switch";

type ListHeaderProps = {
  articles: Articles;
  conditions: Conditions;
  /** 絞り込みや、質問の例を選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 何を並べているかと、並べるものを変える部品。 */
export function ListHeader({ articles, conditions, onChoose }: ListHeaderProps) {
  const asked = articles.kind !== "listing";
  const reading = !!conditions.article;
  const space = asked ? "mb-4" : isWhole(articles.conditions) && !reading ? "mt-10" : "mt-6";

  return (
    <header className={`grid grid-cols-1 gap-4 ${space}`}>
      {asked ? (
        <Verdict articles={articles} conditions={conditions} onAsk={onChoose} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {/* 探した答えを待つ間は、今の一覧の呼び名を残す */}
          <h2 className="text-head">{listName({ ...conditions, q: undefined })}</h2>
          <SortSwitch conditions={conditions} />
        </div>
      )}
      <FilterBar
        facets={articles.facets}
        conditions={conditions}
        // 並べただけのときは、この上の大きな枠で選べる
        withCategories={asked || reading}
        // 記事を読んでいる間は、図を畳んでいる
        legend={articles.kind === "ranking" && !reading}
        onChoose={onChoose}
      />
    </header>
  );
}
