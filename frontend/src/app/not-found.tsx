import { Search } from "lucide-react";
import Link from "next/link";
import { BUTTON_CLASSES, LOOK_CLASSES } from "@/components/button";
import { Main } from "@/components/main";
import { PageTitle } from "@/components/page-title";

export default function NotFound() {
  return (
    <Main>
      <PageTitle name="このページはありません" />
      <h1 className="pt-4 text-hero">このページはありません</h1>
      <p className="mt-4 text-ink-muted">URL が間違っているか、削除されています。</p>
      <Link href="/" className={`${BUTTON_CLASSES} ${LOOK_CLASSES.primary} mt-6 px-5`}>
        <Search size={16} aria-hidden />
        記事を探す
      </Link>
    </Main>
  );
}
