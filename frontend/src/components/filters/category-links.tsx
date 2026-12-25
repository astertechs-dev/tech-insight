import type { Facet } from "@/lib/api/schema";
import type { Conditions } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";
import { optionsOf } from "./options";

type CategoryLinksProps = {
  categories: Facet[];
  conditions: Conditions;
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** カテゴリごとの件数。押すと、そのカテゴリの記事の一覧へ移る。 */
export function CategoryLinks({ categories, conditions, onChoose }: CategoryLinksProps) {
  // 選んでも何も並ばないものは、見せない
  const options = optionsOf("category", categories, conditions).filter(({ count }) => count > 0);
  if (options.length === 0) return null;
  return (
    <ul aria-label="カテゴリ" className="flex min-w-0 flex-wrap gap-x-5 text-ui">
      {options.map(({ name, count, href }) => (
        <li key={name} className="min-w-0">
          <SwitchLink
            href={href}
            onClick={onChoose}
            className="flex min-h-control items-center gap-1.5 decoration-1 underline-offset-3 hover:underline"
          >
            <span className="truncate">{name}</span>
            <span className="text-ink-faint tabular-nums">{count.toLocaleString("ja-JP")}</span>
            <span className="sr-only">件</span>
          </SwitchLink>
        </li>
      ))}
    </ul>
  );
}
