import type { ReactNode } from "react";

const SHAPE_CLASSES = {
  page: "max-w-273 px-gutter pt-6 pb-16 sm:pt-10 roomy:sm:pt-24",
  /** 本文と見え方を並べられる幅まで広げる */
  writing: "max-w-366 px-gutter pt-6 pb-10",
};

type MainProps = {
  shape?: keyof typeof SHAPE_CLASSES;
  children: ReactNode;
};

/** 画面の本文。幅と余白を、どの画面でもそろえる。 */
export function Main({ shape = "page", children }: MainProps) {
  return <main className={`mx-auto mb-notice w-full ${SHAPE_CLASSES[shape]}`}>{children}</main>;
}
