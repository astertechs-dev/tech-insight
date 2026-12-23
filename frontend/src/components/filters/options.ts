import type { Facet } from "@/lib/api/schema";
import { type Conditions, type Filter, filterName, hrefWith } from "@/lib/conditions";

export type Option = {
  name: string;
  /** 選んだときの件数 */
  count: number;
  chosen: boolean;
  /** 選んだときの URL。選んであるものは、もう一度選ぶと外れる */
  href: string;
};

export function optionsOf(filter: Filter, facets: Facet[], conditions: Conditions): Option[] {
  return facets.map(({ name, count }) => {
    const value = filter === "year" ? Number(name) : name;
    const chosen = value === conditions[filter];
    return {
      name: filterName(filter, value),
      count,
      chosen,
      href: hrefWith(conditions, { [filter]: chosen ? undefined : value }),
    };
  });
}
