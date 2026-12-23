"use client";

import { useQueryClient } from "@tanstack/react-query";
import { type ComponentProps, type MouseEvent, useEffect } from "react";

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

/**
 * 画面が動き出した直後に押された `SwitchLink` に、追いつく。
 *
 * リンクを押せるようになってから、Next.js が URL の変化を見始めるまでには、わずかな間がある。
 * その間に押されると、URL だけが変わり、画面は変わらない。
 */
export function useCatchUp() {
  useEffect(() => {
    // Next.js が見始めるのは、すべての部品の準備ができた後なので、そこまで待つ
    const timer = setTimeout(() => window.history.replaceState(null, "", window.location.href));
    return () => clearTimeout(timer);
  }, []);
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
