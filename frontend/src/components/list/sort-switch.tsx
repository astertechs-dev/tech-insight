import { type Conditions, hrefWith } from "@/lib/conditions";
import { OptionLinks } from "../option-links";

const ORDERS = [
  ["newest", "新しい順"],
  ["oldest", "古い順"],
] as const;

export function SortSwitch({ conditions }: { conditions: Conditions }) {
  return (
    <OptionLinks
      label="並べ替え"
      options={ORDERS}
      chosen={conditions.sort}
      hrefOf={(sort) => hrefWith(conditions, { sort })}
    />
  );
}
