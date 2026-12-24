import type { Facet } from "@/lib/api/schema";
import type { Conditions } from "@/lib/conditions";
import { categoryColor, Grain } from "../category";
import { KeepPlace } from "../keep-place";
import { SwitchLink } from "../switch-link";
import { type Option, optionsOf } from "./options";

const CELL_CLASSES =
  "group/cell relative flex h-full flex-wrap items-center gap-x-2 px-3 py-3.5 text-ui @xl:px-4.5";

type CategoryStripProps = {
  categories: Facet[];
  conditions: Conditions;
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** カテゴリごとの件数を、1 つずつの枠に並べる。押すと、そのカテゴリに絞り込む。 */
export function CategoryStrip({ categories, conditions, onChoose }: CategoryStripProps) {
  if (categories.length === 0) return null;

  return (
    <KeepPlace
      role="group"
      aria-label="カテゴリ"
      className="overflow-hidden bg-panel first:rounded-t-card last:rounded-b-card"
    >
      <ul className="-mt-px -ml-px grid @3xs:grid-cols-2 @xl:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
        {optionsOf("category", categories, conditions).map((option) => (
          <li key={option.name} className="min-w-0 border-t border-l border-line">
            <Cell {...option} onChoose={onChoose} />
          </li>
        ))}
      </ul>
    </KeepPlace>
  );
}

type CellProps = Option & Pick<CategoryStripProps, "onChoose">;

function Cell({ name, count, chosen, href, onChoose }: CellProps) {
  const content = (
    <>
      <span className="flex min-w-0 flex-auto items-center gap-2">
        <Grain category={name} className="size-2.75" />
        <span className="truncate">{name}</span>
      </span>
      <span className="text-count tabular-nums">{count.toLocaleString("ja-JP")}</span>
      <span className="sr-only">件</span>
    </>
  );

  // 選んでも何も並ばないものは、押せないようにする
  if (count === 0 && !chosen) {
    return <span className={`${CELL_CLASSES} text-ink-faint`}>{content}</span>;
  }
  return (
    <SwitchLink
      href={href}
      onClick={onChoose}
      aria-current={chosen ? "true" : undefined}
      className={`${CELL_CLASSES} -outline-offset-2 hover:bg-control aria-[current=true]:bg-control aria-[current=true]:font-bold`}
    >
      {content}
      {/* 選んだときの線を、重ねたときにも薄く見せて、押せることを伝える */}
      <span
        aria-hidden
        className={`absolute inset-x-0 bottom-0 h-0.75 bg-current ${categoryColor(name)} ${chosen ? "" : "opacity-0 group-hover/cell:opacity-45"}`}
      />
    </SwitchLink>
  );
}
