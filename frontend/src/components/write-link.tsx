"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BUTTON_CLASSES, LOOK_CLASSES } from "./button";

const PATH = "/articles/new";

/** 記事を書く画面へのリンク。書いている間は、出さない。 */
export function WriteLink() {
  const pathname = usePathname();
  if (pathname === PATH || pathname?.endsWith("/edit")) return null;
  return (
    <Link href={PATH} className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`}>
      <Pencil size={15} aria-hidden />
      記事を書く
    </Link>
  );
}
