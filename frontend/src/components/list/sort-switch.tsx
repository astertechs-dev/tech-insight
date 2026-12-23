import { type Conditions, toHref } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";

const ORDERS = [
  ["newest", "新しい順"],
  ["oldest", "古い順"],
] as const;

export function SortSwitch({ conditions }: { conditions: Conditions }) {
  return (
    <div
      role="group"
      aria-label="並べ替え"
      className="flex rounded-control bg-inset text-ui text-ink-muted inset-ring inset-ring-line"
    >
      {ORDERS.map(([sort, name]) => (
        <SwitchLink
          key={sort}
          href={toHref({ ...conditions, sort, page: 1 })}
          aria-current={sort === conditions.sort ? "true" : undefined}
          className="flex min-h-control items-center rounded-control px-3.5 hover:text-ink aria-[current=true]:bg-control aria-[current=true]:font-bold aria-[current=true]:text-ink aria-[current=true]:inset-ring aria-[current=true]:inset-ring-line-strong"
        >
          {name}
        </SwitchLink>
      ))}
    </div>
  );
}
