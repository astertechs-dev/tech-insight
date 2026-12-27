"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { Waiting } from "./waiting";

/** ほかの画面へのリンク。押してから画面が開くまで時間がかかったら、待っていることを伝える。 */
export function ScreenLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <Opening />
    </Link>
  );
}

function Opening() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  // リンクの名前に混ざらないように、リンクの外に置く
  return createPortal(
    <Waiting active place="screen">
      画面を開いています…
    </Waiting>,
    document.body,
  );
}
