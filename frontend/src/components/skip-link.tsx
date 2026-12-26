import type { ReactNode } from "react";
import { jump } from "@/lib/jump";
import { BUTTON_CLASSES, LOOK_CLASSES } from "./button";

type SkipLinkProps = {
  /** 移る先の id */
  to: string;
  className?: string;
  children: ReactNode;
};

/** 続けて並ぶものを飛ばして、その先へ移るリンク。キーボードで選んだときだけ見える。 */
export function SkipLink({ to, className = "", children }: SkipLinkProps) {
  return (
    <div className={`absolute z-30 ${className}`}>
      <a
        href={`#${to}`}
        onClick={jump}
        className={`sr-only focus:not-sr-only focus:px-3.5 ${BUTTON_CLASSES} ${LOOK_CLASSES.primary}`}
      >
        {children}
      </a>
    </div>
  );
}
