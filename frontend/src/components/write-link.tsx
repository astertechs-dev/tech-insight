"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BUTTON_CLASSES, LOOK_CLASSES } from "./button";

const PATH = "/articles/new";

/** 記事を書く画面へのリンク。その画面では、出さない。 */
export function WriteLink() {
  if (usePathname() === PATH) return null;
  return (
    <Link href={PATH} className={`${BUTTON_CLASSES} ${LOOK_CLASSES.primary} px-3.5`}>
      <Pencil size={15} aria-hidden />
      記事を書く
    </Link>
  );
}
