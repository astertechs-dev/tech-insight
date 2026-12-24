import type { ComponentProps, MouseEvent } from "react";

type Look = "primary" | "danger" | "plain" | "quiet";

export const BUTTON_CLASSES =
  "inline-flex min-h-control items-center justify-center gap-2 rounded-control text-ui font-bold wrap-anywhere break-keep";

export const LOOK_CLASSES: Record<Look, string> = {
  primary: "bg-action text-on-action hover:bg-action/86 forced-colors:border",
  danger: "bg-danger text-on-action hover:bg-danger/86 forced-colors:border",
  plain: "bg-control inset-ring inset-ring-line hover:inset-ring-line-strong",
  quiet: "text-ink-muted hover:bg-control hover:text-ink",
};

type ButtonProps = ComponentProps<"button"> & {
  /**
   * `primary` は、その画面でいちばん押してほしいもの 1 つに使う。上の帯の「記事を書く」は、別に数える。
   * `danger` は、押すと元に戻せないものに使う
   */
  look?: Look;
  /** 絵だけのボタン。縦と横を同じ長さにする */
  square?: boolean;
  /** 続けて押すことのあるボタンか。ほかのボタンは、ダブルクリックしても、1 回だけ押したことにする */
  repeatable?: boolean;
};

/**
 * ダブルクリックの 2 回目を、なかったことにする。次に押し始めたら、やめる。
 *
 * 1 回目で画面が変わると、2 回目は、同じ場所に来た欄やリンクに当たる。
 */
function ignoreRest(event: UIEvent) {
  if (event.detail > 1) {
    event.preventDefault();
    event.stopPropagation();
  } else {
    document.removeEventListener("click", ignoreRest, true);
  }
}

/** 押すと何かをするボタン。`aria-disabled` の間は、現在地を失わないように選べるままにし、押しても何もしない。 */
export function Button({
  look = "plain",
  square,
  repeatable,
  className = "",
  onClick,
  ...props
}: ButtonProps) {
  function press(event: MouseEvent<HTMLButtonElement>) {
    if (props["aria-disabled"] || (event.detail > 1 && !repeatable)) return;
    if (!repeatable) document.addEventListener("click", ignoreRest, true);
    onClick?.(event);
  }
  return (
    <button
      type="button"
      onClick={press}
      className={`${BUTTON_CLASSES} ${LOOK_CLASSES[look]} ${square ? "w-control flex-none" : "px-3.5"} ${className}`}
      {...props}
    />
  );
}
