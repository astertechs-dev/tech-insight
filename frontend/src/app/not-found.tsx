import Link from "next/link";
import { Main } from "@/components/main";
import { PageTitle } from "@/components/page-title";

export default function NotFound() {
  return (
    <Main>
      <PageTitle name="このページはありません" />
      <h1 className="text-verdict">このページはありません</h1>
      <p className="mt-1 text-ink-muted">
        URL が間違っているか、削除されています。
        <Link href="/" className="font-bold underline underline-offset-3">
          記事を探す
        </Link>
      </p>
    </Main>
  );
}
