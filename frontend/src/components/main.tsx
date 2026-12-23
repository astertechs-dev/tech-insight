import type { ReactNode } from "react";

/** 画面の本文。幅と余白を、どの画面でもそろえる。 */
export function Main({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-260 px-gutter pt-10 pb-24">{children}</main>;
}
