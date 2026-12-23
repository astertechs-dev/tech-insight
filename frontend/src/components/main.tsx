import type { ReactNode } from "react";

const SHAPE_CLASSES = {
  list: "max-w-260 px-gutter pt-10 pb-24",
  /** 上の余白を詰めて、一覧と記事を並べられる幅まで広げる */
  reading: "max-w-225 sm:px-gutter sm:pt-3.5 sm:pb-3.5 beside:max-w-390",
  /** 本文と見え方を並べられる幅まで広げる */
  writing: "max-w-366 px-gutter pt-6 pb-10",
};

type MainProps = {
  shape?: keyof typeof SHAPE_CLASSES;
  children: ReactNode;
};

/** 画面の本文。幅と余白を、どの画面でもそろえる。 */
export function Main({ shape = "list", children }: MainProps) {
  return <main className={`mx-auto ${SHAPE_CLASSES[shape]}`}>{children}</main>;
}
