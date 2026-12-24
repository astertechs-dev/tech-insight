import { X } from "lucide-react";
import type { Facet } from "@/lib/api/schema";
import type { Conditions } from "@/lib/conditions";
import { Grain } from "../category";
import { SwitchLink } from "../switch-link";
import { type Option, optionsOf } from "./options";

const CHIP_CLASSES = "min-h-control items-center gap-1.5 text-ui @lg:gap-2";

type CategoryChipsProps = {
  categories: Facet[];
  conditions: Conditions;
  /** 図の粒の色の説明を兼ねるか。兼ねるなら、0 件のカテゴリも必ず見せる */
  legend: boolean;
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 見つかった記事のカテゴリを、件数を添えて並べる。押すと絞り込む。 */
export function CategoryChips({ categories, conditions, legend, onChoose }: CategoryChipsProps) {
  const options = optionsOf("category", categories, conditions);
  // どれも 0 件なら、選べるものがない。ただし、選んであるものは、外せるように残す
  if (!legend && !options.some(({ count, chosen }) => count > 0 || chosen)) return null;

  return (
    <div role="group" aria-label="カテゴリ" className="contents">
      {options.map((option) => (
        <Chip key={option.name} {...option} legend={legend} onChoose={onChoose} />
      ))}
    </div>
  );
}

function Chip({
  name,
  count,
  chosen,
  href,
  legend,
  onChoose,
}: Option & Pick<CategoryChipsProps, "legend" | "onChoose">) {
  const content = (
    <>
      <Grain category={name} className="size-2.25" />
      <span className="truncate">{name}</span>
      <span className="tabular-nums">{count.toLocaleString("ja-JP")}</span>
      <span className="sr-only">件</span>
    </>
  );

  // 選んでも何も並ばないものは、押せないようにする。幅が狭ければ、記事を早く見せるために、
  // 押せるものの後ろに低く並べるか、省く
  if (count === 0 && !chosen) {
    return (
      <span
        className={`${legend ? "flex" : "hidden @lg:flex"} order-1 items-center gap-1.5 px-2 text-ui text-ink-faint @lg:order-none @lg:min-h-control @lg:gap-2`}
      >
        {content}
      </span>
    );
  }
  return (
    <SwitchLink
      href={href}
      onClick={onChoose}
      aria-current={chosen ? "true" : undefined}
      className={`${CHIP_CLASSES} flex max-w-full rounded-full bg-control px-2.5 inset-ring inset-ring-line hover:inset-ring-line-strong aria-[current=true]:font-bold aria-[current=true]:inset-ring-line-strong @lg:px-3`}
    >
      {content}
      {chosen && <X size={16} aria-hidden className="flex-none text-ink-faint" />}
    </SwitchLink>
  );
}
