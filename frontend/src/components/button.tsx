import type { ComponentProps } from "react";

type Look = "primary" | "plain";

const LOOK_CLASSES: Record<Look, string> = {
  primary: "bg-action text-on-action hover:bg-action/86",
  plain: "bg-control inset-ring inset-ring-line hover:inset-ring-line-strong",
};

type ButtonProps = ComponentProps<"button"> & {
  /** `primary` は、その画面でいちばん押してほしいものだけに使う */
  look?: Look;
};

export function Button({ look = "plain", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-control px-3.5 text-ui font-bold whitespace-nowrap ${LOOK_CLASSES[look]} ${className}`}
      {...props}
    />
  );
}
