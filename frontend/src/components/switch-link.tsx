"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useSearchParams } from "next/navigation";
import { type ComponentProps, type MouseEvent, useEffect, useState } from "react";

/**
 * 画面を開き直さずに、URL の条件だけを変える。
 *
 * 今と同じ URL なら、普通のリンクで開き直したときのように、API から受け取り直す。
 * `chosen` には、「戻る」で帰ってきたら続きから選べるようにする、リンクの id を渡す。
 */
export function useSwitchTo() {
  const client = useQueryClient();

  return (href: string, chosen?: string) => {
    if (new URL(href, window.location.href).href === window.location.href) {
      void client.refetchQueries({ type: "active" });
    } else {
      // 今の履歴に残す。渡されなければ、前に残したものを消す
      window.history.replaceState({ ...window.history.state, chosen }, "");
      window.history.pushState(null, "", href);
    }
  };
}

/** 「戻る」で帰ってきた画面なら、そこで最後に選んだリンクを答える。`resume` の付いたものに限る。 */
export const chosenLink = () => document.getElementById(window.history.state?.chosen);

/**
 * 画面が動き出した直後に押された `SwitchLink` に、追いつく。
 *
 * リンクを押せるようになってから、Next.js が URL の変化を見始めるまでには、わずかな間がある。
 * その間に押されると、URL だけが変わり、画面は変わらない。
 */
export function useCatchUp() {
  const [opened] = useState(`${usePathname()}?${useSearchParams()}`); // 画面を開いたときの URL

  useEffect(() => {
    // Next.js が見始めるのは、すべての部品の準備ができた後なので、そこまで待つ
    const timer = setTimeout(() => {
      const { href, pathname, searchParams } = new URL(window.location.href);
      // 変わっていないのに知らせると、ほかの画面へ移る途中だったときに、取り消してしまう
      if (`${pathname}?${searchParams}` !== opened) window.history.replaceState(null, "", href);
    });
    return () => clearTimeout(timer);
  }, [opened]);
}

type SwitchLinkProps = ComponentProps<"a"> & {
  href: string;
  /** 「戻る」で帰ってきたら、ここから続けて選べるようにするか。`id` も要る */
  resume?: boolean;
};

/**
 * 画面を開き直さずに、URL の条件だけを変えるリンク。
 *
 * 普通のリンクとしても働くので、新しいタブで開くことも、JavaScript が動く前に押すこともできる。
 */
export function SwitchLink({ href, resume, onClick, ...props }: SwitchLinkProps) {
  const switchTo = useSwitchTo();

  function press(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    switchTo(href, resume ? props.id : undefined);
    onClick?.(event);
  }

  return <a href={href} onClick={press} {...props} />;
}
