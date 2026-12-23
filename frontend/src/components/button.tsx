import type { ComponentProps } from "react";

type Look = "primary" | "plain";

export const BUTTON_CLASSES =
  "inline-flex min-h-control items-center justify-center gap-2 rounded-control text-ui font-bold wrap-anywhere break-keep";

export const LOOK_CLASSES: Record<Look, string> = {
  primary: "bg-action text-on-action hover:bg-action/86 forced-colors:border",
  plain: "bg-control inset-ring inset-ring-line hover:inset-ring-line-strong",
};

type ButtonProps = ComponentProps<"button"> & {
  /** `primary` は、その画面でいちばん押してほしいもの 1 つに使う。上の帯の「記事を書く」は、別に数える */
  look?: Look;
  /** 絵だけのボタン。縦と横を同じ長さにする */
  square?: boolean;
};

export function Button({ look = "plain", square, className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`${BUTTON_CLASSES} ${LOOK_CLASSES[look]} ${square ? "w-control flex-none" : "px-3.5"} ${className}`}
      {...props}
    />
  );
}
