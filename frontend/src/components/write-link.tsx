"use client";

import { usePathname } from "next/navigation";
import type { ArticleDetail } from "@/lib/api/schema";
import { isChanged, isStarted } from "@/lib/draft";
import { useWritten } from "./draft-provider";
import { ScreenLink } from "./screen-link";

const PATH = "/articles/new";

/** 記事を書く画面へのリンク。書きかけがあれば、名前で分かるようにする。書いている間は、出さない。 */
export function WriteLink({ className }: { className: string }) {
  const pathname = usePathname();
  if (pathname === PATH || pathname?.endsWith("/edit")) return null;
  return (
    <ScreenLink href={PATH} className={className}>
      <WriteName />
    </ScreenLink>
  );
}

function WriteName() {
  const written = useWritten("new");
  // 文字の数をそろえて、書きかけを読み取ったときに、隣のものを動かさない
  return written && isStarted(written.draft) ? "続きを書く" : "記事を書く";
}

type EditLinkProps = { article: ArticleDetail; href: string; className?: string };

/** 記事を編集する画面へのリンク。保存していない変更があれば、名前で分かるようにする。 */
export function EditLink({ article, href, className }: EditLinkProps) {
  const written = useWritten(String(article.id));
  const changed = written && isChanged(written.draft, written.base?.article ?? article);
  return (
    <ScreenLink href={href} className={className}>
      {changed ? "編集を続ける" : "編集"}
    </ScreenLink>
  );
}
