import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-260 px-[clamp(1rem,2.4vw,2rem)] py-16">
      <h1 className="text-verdict">このページはありません</h1>
      <p className="mt-1 text-ink-muted">
        URL が間違っているか、削除されています。
        <Link href="/" className="font-bold underline underline-offset-3">
          記事を探す
        </Link>
      </p>
    </main>
  );
}
