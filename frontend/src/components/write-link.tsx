"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PATH = "/articles/new";

/** 記事を書く画面へのリンク。書いている間は、出さない。 */
export function WriteLink({ className }: { className: string }) {
  const pathname = usePathname();
  if (pathname === PATH || pathname?.endsWith("/edit")) return null;
  return (
    <Link href={PATH} className={className}>
      記事を書く
    </Link>
  );
}
