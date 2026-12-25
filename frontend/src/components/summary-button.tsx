import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { BUTTON_CLASSES, LOOK_CLASSES } from "./button";

const LOOKS = {
  plain: `${BUTTON_CLASSES} ${LOOK_CLASSES.plain} px-3.5`,
  /** 同じようなボタンを並べて、記事を選ぶ邪魔にならないようにするときに使う */
  quiet:
    "inline-flex min-h-control items-center gap-1 rounded-control px-2 text-ui hover:bg-control",
};

type SummaryButtonProps = {
  look?: keyof typeof LOOKS;
  className?: string;
  children: ReactNode;
};

/** `<details>` を開くボタン。開くと矢印が上を向くように、`<details>` には `group/details` を付ける。 */
export function SummaryButton({ look = "plain", className = "", children }: SummaryButtonProps) {
  return (
    <summary
      className={`${LOOKS[look]} ${className} cursor-pointer [&::-webkit-details-marker]:hidden`}
    >
      {children}
      <ChevronDown size={16} aria-hidden className="text-ink-faint group-open/details:rotate-180" />
    </summary>
  );
}
