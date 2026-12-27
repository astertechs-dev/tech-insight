"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps, MouseEvent } from "react";
import { changeUrl } from "./travel";

/**
 * 一覧の id。左右に並べた画面では、この中だけを送る。送った位置は、ブラウザーが戻さないので、自分で覚える。
 * どの一覧の位置なのかが分かるように、並んでいる一覧の条件を、`data-key` に入れておく
 */
export const LIST_ID = "list";

/**
 * 画面を開き直さずに、URL の条件だけを変える。
 *
 * 今と同じ URL なら、普通のリンクで開き直したときのように、API から受け取り直す。
 * `chosen` には、「戻る」で帰ってきたら続きから選べるようにする、リンクの id を渡す。
 */
export function useSwitchTo() {
  const client = useQueryClient();

  return (href: string, chosen?: string) => {
    const list = document.getElementById(LIST_ID);
    if (new URL(href, window.location.href).href === window.location.href) {
      void client.refetchQueries({ type: "active" });
      // 開いている記事の行を押しただけなら、動かさない。次の一覧を待つ間は、まだ前の一覧が見えている
      const waiting = list?.querySelector('[aria-busy="true"]');
      if (list && !chosen && !waiting) list.scrollTop = 0;
    } else {
      // 左右に並べていなければ、一覧の中は送れないので、位置は残さない
      const scrolls = list && list.scrollHeight > list.clientHeight;
      const left = scrolls ? { key: list.dataset.key, top: list.scrollTop } : undefined;
      // 今の履歴に残す。渡されなければ、前に残したものを消す
      window.history.replaceState({ ...window.history.state, chosen, left }, "");
      changeUrl("pushState", href);
    }
  };
}

/** 「戻る」で帰ってきた画面なら、そこで最後に選んだリンクを答える。`resume` の付いたものに限る。 */
export const chosenLink = () => document.getElementById(window.history.state?.chosen);

/**
 * 「戻る」で帰ってきた画面なら、離れたときに一覧を送っていた量を答える。
 *
 * 届くのを待つ間に離れた画面には、その前の一覧の位置が残っている。`key` の一覧のものでなければ、使わない。
 */
export function leftAt(key: string | undefined): number | undefined {
  const left = window.history.state?.left;
  return left && left.key === key ? left.top : undefined;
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
