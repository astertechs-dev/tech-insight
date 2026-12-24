import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";
import { WriteLink } from "./write-link";

/** どの画面でも上に置く帯。 */
export function Header() {
  return (
    <header className="flex min-h-15 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-bar px-gutter py-2">
      <Link href="/" className="flex min-h-control items-center gap-2.5 font-bold">
        <Logo />
        TechInsight
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <ThemeToggle />
        <WriteLink />
      </div>
    </header>
  );
}

/** 積み上がった記事の粒と、その中から見つけた 1 粒。`app/icon.svg` と同じ形にする。 */
function Logo() {
  return (
    <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">
      <g fill="currentColor">
        <circle cx="3" cy="19" r="2.6" />
        <circle cx="9.4" cy="19" r="2.6" />
        <circle cx="15.8" cy="19" r="2.6" />
        <circle cx="6.2" cy="13.4" r="2.6" />
        <circle cx="12.6" cy="13.4" r="2.6" />
        <circle cx="9.4" cy="7.8" r="2.6" />
      </g>
      <circle cx="26.4" cy="19" r="3.2" className="fill-brand" />
    </svg>
  );
}
