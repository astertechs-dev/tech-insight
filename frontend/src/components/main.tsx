import type { ReactNode } from "react";

type MainProps = {
  /** 記事を読んでいる間は、上の余白を詰めて、一覧と並べられる幅まで広げる */
  reading?: boolean;
  children: ReactNode;
};

/** 画面の本文。幅と余白を、どの画面でもそろえる。 */
export function Main({ reading, children }: MainProps) {
  return (
    <main
      className={`mx-auto ${reading ? "max-w-225 sm:px-gutter sm:pt-3.5 sm:pb-3.5 beside:max-w-390" : "max-w-260 px-gutter pt-10 pb-24"}`}
    >
      {children}
    </main>
  );
}
