import { type Conditions, hrefWith } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";
import { pagesToShow } from "./pages";

type PaginationProps = {
  conditions: Conditions;
  lastPage: number;
  /** ページを移ったあとに呼ぶ */
  onMove: () => void;
};

const STEP_CLASSES = "flex min-h-control items-center rounded-control px-3 hover:bg-hover";

export function Pagination({ conditions, lastPage, onMove }: PaginationProps) {
  if (lastPage === 1) return null;

  const { page } = conditions;
  const linkTo = (page: number) => ({ href: hrefWith(conditions, { page }), onClick: onMove });

  return (
    <nav
      aria-label="ページの移動"
      className="flex items-center justify-center gap-1 px-gutter py-6 text-ui font-bold"
    >
      {page > 1 && (
        <SwitchLink {...linkTo(page - 1)} rel="prev" className={STEP_CLASSES}>
          前へ
        </SwitchLink>
      )}
      <ol className="hidden items-center gap-1 @xl:flex">
        {pagesToShow(page, lastPage).map((shown, i) => (
          <li key={i}>
            {shown === "skip" ? (
              <span className="px-1 text-ink-faint">…</span>
            ) : (
              <SwitchLink
                {...linkTo(shown)}
                aria-label={`${shown} ページ目`}
                aria-current={shown === page ? "page" : undefined}
                className="grid min-h-control min-w-control place-items-center rounded-control px-1.5 tabular-nums hover:bg-hover aria-[current=page]:bg-control aria-[current=page]:inset-ring aria-[current=page]:inset-ring-line-strong"
              >
                {shown}
              </SwitchLink>
            )}
          </li>
        ))}
      </ol>
      <p className="px-3 text-ink-muted tabular-nums @xl:hidden">
        {page} / {lastPage}
      </p>
      {page < lastPage && (
        <SwitchLink {...linkTo(page + 1)} rel="next" className={STEP_CLASSES}>
          次へ
        </SwitchLink>
      )}
    </nav>
  );
}
