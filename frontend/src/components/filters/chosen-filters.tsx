import { X } from "lucide-react";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { Grain } from "../category";
import { KeepPlace } from "../keep-place";
import { SwitchLink } from "../switch-link";

/** 選んでいる絞り込みを並べる。1 つずつでも、まとめてでも外せる。 */
export function ChosenFilters({ conditions }: { conditions: Conditions }) {
  const chosen = chosenFilters(conditions);

  return (
    <KeepPlace role="group" aria-label="選んでいる絞り込み" className="min-w-0 text-ui">
      <ul className="flex flex-wrap items-center gap-2">
        {chosen.map(({ filter, name }) => (
          <li key={filter} className="min-w-0">
            <SwitchLink
              href={hrefWith(conditions, { [filter]: undefined })}
              aria-label={`${name} を外す`}
              className="flex min-h-control items-center gap-2 rounded-full bg-control pr-2.5 pl-3.5 font-bold inset-ring inset-ring-line-strong"
            >
              {filter === "category" && <Grain category={name} className="size-2.25" />}
              <span className="truncate">{name}</span>
              <X size={16} aria-hidden className="flex-none text-ink-faint" />
            </SwitchLink>
          </li>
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
    </KeepPlace>
  );
}
