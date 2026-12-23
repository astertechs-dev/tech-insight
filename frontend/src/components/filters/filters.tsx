import type { ArticleFacets } from "@/lib/api/schema";
import type { Conditions } from "@/lib/conditions";
import { CategoryStrip } from "./category-strip";
import { optionsOf } from "./options";

type FiltersProps = {
  facets: ArticleFacets;
  conditions: Conditions;
};

/** 記事を絞り込む。選ぶと何件になるかを、選ぶ前に見せる。 */
export function Filters({ facets, conditions }: FiltersProps) {
  return (
    <div role="group" aria-label="絞り込み" className="mt-4">
      <CategoryStrip options={optionsOf("category", facets.categories, conditions)} />
    </div>
  );
}
