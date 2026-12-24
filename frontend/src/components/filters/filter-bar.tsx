import type { ArticleFacets } from "@/lib/api/schema";
import { chosenFilters, type Conditions } from "@/lib/conditions";
import { KeepPlace } from "../keep-place";
import { ChosenFilters } from "./chosen-filters";
import { FilterMenu } from "./filter-menu";
import { optionsOf } from "./options";

type FilterBarProps = {
  facets: ArticleFacets;
  conditions: Conditions;
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 著者と公開した年を選ぶ一覧と、選んでいる絞り込みを、横に並べる。 */
export function FilterBar({ facets, conditions, onChoose }: FilterBarProps) {
  return (
    <KeepPlace
      role="group"
      aria-label="絞り込み"
      className="relative flex flex-wrap items-center gap-2"
    >
      <FilterMenu
        label="著者"
        options={optionsOf("author", facets.authors, conditions)}
        onChoose={onChoose}
      />
      <FilterMenu
        label="公開した年"
        options={optionsOf("year", facets.years, conditions).reverse()}
        onChoose={onChoose}
      />
      {chosenFilters(conditions).length > 0 && <ChosenFilters conditions={conditions} />}
    </KeepPlace>
  );
}
