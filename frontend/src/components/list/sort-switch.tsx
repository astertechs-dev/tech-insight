import { type Conditions, hrefWith } from "@/lib/conditions";
import { SEGMENT_CLASSES, SEGMENTS_CLASSES } from "../segments";
import { SwitchLink } from "../switch-link";

const ORDERS = [
  ["newest", "新しい順"],
  ["oldest", "古い順"],
] as const;

export function SortSwitch({ conditions }: { conditions: Conditions }) {
  return (
    <div role="group" aria-label="並べ替え" className={SEGMENTS_CLASSES}>
      {ORDERS.map(([sort, name]) => (
        <SwitchLink
          key={sort}
          href={hrefWith(conditions, { sort })}
          aria-current={sort === conditions.sort ? "true" : undefined}
          className={SEGMENT_CLASSES}
        >
          {name}
        </SwitchLink>
      ))}
    </div>
  );
}
