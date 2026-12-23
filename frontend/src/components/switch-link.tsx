"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps, MouseEvent } from "react";

/**
 * 画面を開き直さずに、URL の条件だけを変える。
 *
 * 今と同じ URL なら、普通のリンクで開き直したときのように、API から受け取り直す。
 */
export function useSwitchTo() {
  const client = useQueryClient();

  return (href: string) => {
    if (new URL(href, window.location.href).href === window.location.href) {
      void client.refetchQueries({ type: "active" });
    } else {
      window.history.pushState(null, "", href);
    }
  };
}

type SwitchLinkProps = ComponentProps<"a"> & { href: string };

/**
 * 画面を開き直さずに、URL の条件だけを変えるリンク。
 *
 * 普通のリンクとしても働くので、新しいタブで開くことも、JavaScript が動く前に押すこともできる。
 */
export function SwitchLink({ href, onClick, ...props }: SwitchLinkProps) {
  const switchTo = useSwitchTo();

  function press(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    switchTo(href);
    onClick?.(event);
  }

  return <a href={href} onClick={press} {...props} />;
}
