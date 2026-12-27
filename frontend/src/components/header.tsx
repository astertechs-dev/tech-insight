import { LIST_PATH } from "@/lib/conditions";
import { ScreenLink } from "./screen-link";
import { ThemeToggle } from "./theme-toggle";
import { WriteLink } from "./write-link";

const LINK_CLASSES = "flex min-h-control items-center rounded-control px-2 hover:text-ink";

/** どの画面でも上に置く帯。 */
export function Header() {
  return (
    <header className="flex min-h-14 flex-none flex-wrap items-center justify-between gap-x-4 border-b border-line bg-ground px-gutter py-1.5">
      <ScreenLink href="/" className="flex min-h-control items-center text-section">
        TechInsight
      </ScreenLink>
      <nav
        aria-label="画面の移動"
        className="-mr-2 flex flex-wrap items-center gap-x-2 text-ui text-ink-faint"
      >
        <ThemeToggle />
        <ScreenLink href={LIST_PATH} className={LINK_CLASSES}>
          すべての記事
        </ScreenLink>
        <WriteLink className={`${LINK_CLASSES} font-bold text-ink`} />
      </nav>
    </header>
  );
}
