import { categoryColor, Grain } from "../category";
import { SwitchLink } from "../switch-link";
import type { Option } from "./options";

const CELL_CLASSES =
  "relative flex h-full flex-wrap items-center gap-x-2 px-3 py-3.5 text-ui @xl:px-4.5";

/** カテゴリごとの件数を、1 つずつの枠に並べる。 */
export function CategoryStrip({ options }: { options: Option[] }) {
  if (options.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-card border border-line bg-panel">
      <ul
        aria-label="カテゴリ"
        className="-mt-px -ml-px grid @3xs:grid-cols-2 @xl:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]"
      >
        {options.map((option) => (
          <li key={option.name} className="min-w-0 border-t border-l border-line">
            <Cell {...option} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cell({ name, count, chosen, href }: Option) {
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
      aria-current={chosen ? "true" : undefined}
      className={`${CELL_CLASSES} -outline-offset-2 hover:bg-hover aria-[current=true]:bg-control aria-[current=true]:font-bold`}
    >
      {content}
      {chosen && (
        <span
          aria-hidden
          className={`absolute inset-x-0 bottom-0 h-0.75 bg-current ${categoryColor(name)}`}
        />
      )}
    </SwitchLink>
  );
}
