import { X } from "lucide-react";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { Grain } from "../category";
import { useKeepPlace } from "../keep-place";
import { SwitchLink } from "../switch-link";

/** 選んでいる絞り込みを並べる。1 つずつでも、まとめてでも外せる。 */
export function ChosenFilters({ conditions }: { conditions: Conditions }) {
  const place = useKeepPlace<HTMLUListElement>();
  const chosen = chosenFilters(conditions);

  return (
    <ul
      ref={place}
      aria-label="選んでいる絞り込み"
      tabIndex={-1}
      className="flex min-w-0 flex-wrap items-center gap-2 text-ui outline-none"
    >
      {chosen.map(({ filter, name }) => (
        <Chosen
          key={filter}
          name={name}
          category={filter === "category"}
          withoutThis={hrefWith(conditions, { [filter]: undefined })}
        />
      ))}
      {chosen.length > 1 && (
        <li>
          <SwitchLink
            href={hrefWith(conditions, NO_FILTERS)}
            className="flex min-h-control items-center text-ink-muted underline underline-offset-3 hover:text-ink"
          >
            すべて外す
          </SwitchLink>
        </li>
      )}
    </ul>
  );
}

type ChosenProps = { name: string; category: boolean; withoutThis: string };

function Chosen({ name, category, withoutThis }: ChosenProps) {
  return (
    <li ref={useKeepPlace<HTMLLIElement>()} className="min-w-0">
      <SwitchLink
        href={withoutThis}
        aria-label={`${name} を外す`}
        className="flex min-h-control items-center gap-2 rounded-full bg-control pr-2.5 pl-3.5 font-bold inset-ring inset-ring-line-strong"
      >
        {category && <Grain category={name} className="size-2.25" />}
        <span className="truncate">{name}</span>
        <X size={16} aria-hidden className="flex-none text-ink-faint" />
      </SwitchLink>
    </li>
  );
}
