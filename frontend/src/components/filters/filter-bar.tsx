import type { ArticleFacets } from "@/lib/api/schema";
import { chosenFilters, type Conditions } from "@/lib/conditions";
import { KeepPlace } from "../keep-place";
import { CategoryChips } from "./category-chips";
import { ChosenFilters } from "./chosen-filters";
import { FilterMenu } from "./filter-menu";
import { optionsOf } from "./options";

type FilterBarProps = {
  facets: ArticleFacets;
  conditions: Conditions;
  /** カテゴリも、ここで選べるようにするか */
  withCategories: boolean;
  /** 並べたカテゴリが、図の粒の色の説明を兼ねるか */
  legend?: boolean;
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 著者と公開した年を選ぶ一覧と、選んでいる絞り込みを、横に並べる。 */
export function FilterBar({
  facets,
  conditions,
  withCategories,
  legend = false,
  onChoose,
}: FilterBarProps) {
  const chosen = chosenFilters(conditions);
  // 選んであるカテゴリが、並べたカテゴリの中にあれば、そこで外せる
  const inChips = withCategories && facets.categories.some((c) => c.name === conditions.category);
  const others = chosen.filter(({ filter }) => !(inChips && filter === "category"));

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
      {withCategories && (
        <CategoryChips
          categories={facets.categories}
          conditions={conditions}
          legend={legend}
          onChoose={onChoose}
        />
      )}
      {others.length > 0 && (
        <ChosenFilters filters={others} several={chosen.length > 1} conditions={conditions} />
      )}
    </KeepPlace>
  );
}
