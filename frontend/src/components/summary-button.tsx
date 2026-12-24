import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { BUTTON_CLASSES, LOOK_CLASSES } from "./button";

/** `<details>` を開くボタン。開くと矢印が上を向くように、`<details>` には `group/details` を付ける。 */
export function SummaryButton({ children }: { children: ReactNode }) {
  return (
    <summary
      className={`${BUTTON_CLASSES} ${LOOK_CLASSES.plain} cursor-pointer px-3.5 [&::-webkit-details-marker]:hidden`}
    >
      {children}
      <ChevronDown size={16} aria-hidden className="text-ink-faint group-open/details:rotate-180" />
    </summary>
  );
}
