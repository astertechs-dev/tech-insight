import type { ArticleFacets } from "@/lib/api/schema";
import { chosenFilters, type Conditions } from "@/lib/conditions";
import { KeepPlace } from "../keep-place";
import { CategoryStrip } from "./category-strip";
import { ChosenFilters } from "./chosen-filters";
import { FilterMenu } from "./filter-menu";
import { optionsOf } from "./options";

type FiltersProps = {
  facets: ArticleFacets;
  conditions: Conditions;
};

/** 記事を絞り込む。選ぶと何件になるかを、選ぶ前に見せる。 */
export function Filters({ facets, conditions }: FiltersProps) {
  return (
    <KeepPlace role="group" aria-label="絞り込み" className="mt-4">
      <CategoryStrip options={optionsOf("category", facets.categories, conditions)} />
      <div className="relative mt-3 flex flex-wrap items-center gap-2">
        <FilterMenu label="著者" options={optionsOf("author", facets.authors, conditions)} />
        <FilterMenu
          label="公開した年"
          options={optionsOf("year", facets.years, conditions).reverse()}
        />
        {chosenFilters(conditions).length > 0 && <ChosenFilters conditions={conditions} />}
      </div>
    </KeepPlace>
  );
}
