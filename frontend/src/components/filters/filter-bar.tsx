import type { ReactNode } from "react";
import type { ArticleFacets } from "@/lib/api/schema";
import { chosenFilters, type Conditions } from "@/lib/conditions";
import { KeepPlace } from "../keep-place";
import { ChosenFilters } from "./chosen-filters";
import { FilterMenu } from "./filter-menu";
import { optionsOf } from "./options";

type FilterBarProps = {
  facets: ArticleFacets;
  conditions: Conditions;
  /** 同じ行の右の端に置くもの */
  children?: ReactNode;
};

/** カテゴリ、著者、公開した年を選ぶ一覧を横に並べ、その下に、選んでいる絞り込みを並べる。 */
export function FilterBar({ facets, conditions, children }: FilterBarProps) {
  const chosen = chosenFilters(conditions);
  return (
    <KeepPlace role="group" aria-label="絞り込み" className="relative z-15">
      <div className="-mx-2 flex flex-wrap items-center justify-between gap-x-2">
        <div className="flex flex-wrap items-center">
          <FilterMenu
            label="カテゴリ"
            options={optionsOf("category", facets.categories, conditions)}
          />
          <FilterMenu label="著者" options={optionsOf("author", facets.authors, conditions)} />
          <FilterMenu
            label="公開した年"
            options={optionsOf("year", facets.years, conditions).reverse()}
          />
        </div>
        {children}
      </div>
      {chosen.length > 0 && (
        <ChosenFilters filters={chosen} several={chosen.length > 1} conditions={conditions} />
      )}
    </KeepPlace>
  );
}
