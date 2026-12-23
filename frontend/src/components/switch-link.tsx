"use client";

import type { ComponentProps, MouseEvent } from "react";

/** 画面を開き直さずに、URL の条件だけを変える。 */
export function switchTo(href: string) {
  // 今と同じ URL を足すと、「戻る」を押しても画面が変わらなくなる
  if (new URL(href, window.location.href).href !== window.location.href) {
    window.history.pushState(null, "", href);
  }
}

type SwitchLinkProps = ComponentProps<"a"> & { href: string };

/**
 * 画面を開き直さずに、URL の条件だけを変えるリンク。
 *
 * 普通のリンクとしても働くので、新しいタブで開くことも、JavaScript が動く前に押すこともできる。
 */
export function SwitchLink({ href, onClick, ...props }: SwitchLinkProps) {
  function press(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    switchTo(href);
    onClick?.(event);
  }

  return <a href={href} onClick={press} {...props} />;
}
