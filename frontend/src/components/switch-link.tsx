"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useSearchParams } from "next/navigation";
import { type ComponentProps, type MouseEvent, useEffect, useEffectEvent } from "react";
import { articleIn, LIST_PATH } from "@/lib/conditions";
import { reload } from "@/lib/reload";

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

/** 「戻る」を押してから、画面が URL に追いついたかを確かめるまでの時間（ミリ秒） */
const SETTLE_MS = 300;
/** 追いつかせてから、それでも変わらないとみなすまでの時間（ミリ秒） */
const GIVE_UP_MS = 1_000;

/**
 * URL だけが変わり、画面が前のまま残っていたら、画面を URL に追いつかせる。
 *
 * - リンクを押せるようになってから、Next.js が URL の変化を見始めるまでには、わずかな間がある。
 *   その間に押された `SwitchLink` は、画面に届かない。
 * - 再読み込みした直後に「戻る」を押すと、Next.js が、次の画面を受け取っても、見せないまま止まることがある。
 *   知らせ直しても変わらなければ、読み込み直す。
 */
export function useCatchUp() {
  const shown = `${usePathname()}?${useSearchParams()}`;
  /** 追いつかせたら `true` を返す */
  const catchUp = useEffectEvent((givingUp = false) => {
    const { href, pathname, searchParams } = new URL(window.location.href);
    // 変わっていないのに知らせると、ほかの画面へ移る途中だったときに、取り消してしまう
    const ours = pathname === "/" || pathname === LIST_PATH || articleIn(pathname) !== undefined;
    if (!ours || `${pathname}?${searchParams}` === shown) return false;
    if (givingUp) reload();
    else window.history.replaceState({ chosen: window.history.state?.chosen }, "", href);
    return true;
  });

  useEffect(() => {
    // Next.js が見始めるのは、すべての部品の準備ができた後なので、そこまで待つ
    let timer = setTimeout(() => catchUp());
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (catchUp()) timer = setTimeout(() => catchUp(true), GIVE_UP_MS);
      }, SETTLE_MS);
    };
    window.addEventListener("popstate", wait);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", wait);
    };
  }, []);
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
