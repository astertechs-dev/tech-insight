"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useSearchParams } from "next/navigation";
import { type ComponentProps, type MouseEvent, useEffect, useEffectEvent } from "react";
import { articleIn, LIST_PATH } from "@/lib/conditions";
import { reload } from "@/lib/reload";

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
      window.history.pushState(null, "", href);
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

/** 「戻る」を押してから、画面が URL に追いついたかを確かめるまでの時間（ミリ秒） */
const SETTLE_MS = 300;
/** 次の画面を受け取ってから、見せないまま止まったとみなすまでの時間（ミリ秒） */
const GIVE_UP_MS = 1_000;

/**
 * URL だけが変わり、画面が前のまま残っていたら、画面を URL に追いつかせる。
 *
 * - リンクを押せるようになってから、Next.js が URL の変化を見始めるまでには、わずかな間がある。
 *   その間に押された `SwitchLink` は、画面に届かない。
 * - 再読み込みした直後に「戻る」を押すと、Next.js が、次の画面を受け取っても、見せないまま止まることがある。
 *   受け取ってしばらくしても変わらなければ、読み込み直す。まだ受け取っていなければ、届くまで待つ。
 * - 受け取っている途中に、もう一度「戻る」を押しても、止まることがある。次の画面は新しく受け取らないので、
 *   前の画面を受け取り終えたところで確かめる。
 *
 * 待っている間にほかのリンクが押されたら、そちらを取り消さないように、やめる。
 */
export function useCatchUp() {
  const shown = `${usePathname()}?${useSearchParams()}`;
  const catchUp = useEffectEvent((givingUp = false) => {
    const { href, pathname, searchParams } = new URL(window.location.href);
    // 変わっていないのに知らせると、ほかの画面へ移る途中だったときに、取り消してしまう
    const ours = pathname === "/" || pathname === LIST_PATH || articleIn(pathname) !== undefined;
    if (!ours || `${pathname}?${searchParams}` === shown) return;
    if (givingUp) return reload();
    const { chosen, left } = window.history.state ?? {};
    window.history.replaceState({ chosen, left }, "", href);
  });

  useEffect(() => {
    // Next.js が見始めるのは、すべての部品の準備ができた後なので、そこまで待つ
    let settling = setTimeout(() => catchUp());
    const arrivals = new Map<string, () => void>(); // 受け取り終えるのを待っている画面と、待つのをやめる関数
    let { href } = window.location;
    const stop = () => {
      clearTimeout(settling);
      arrivals.forEach((stopWaiting) => stopWaiting());
      arrivals.clear();
    };
    const wait = () => {
      clearTimeout(settling);
      ({ href } = window.location);
      settling = setTimeout(() => catchUp(), SETTLE_MS);
      arrivals.get(href)?.();
      arrivals.set(
        href,
        watchArrival(() => catchUp(true)),
      );
    };
    const press = ({ target, metaKey, ctrlKey, shiftKey, altKey }: globalThis.MouseEvent) => {
      const here = !(metaKey || ctrlKey || shiftKey || altKey);
      const link = target instanceof Element && target.closest<HTMLAnchorElement>("a[href]");
      if (!here || !link) return;
      // `SwitchLink` なら、もう URL が変わっている。画面に届かなかったかもしれないので、始めから待つ
      if (window.location.href !== href) wait();
      // 今の画面を指すリンクなら、ほかへは移らないので、そのまま待つ
      else if (withoutHash(link.href) !== withoutHash(href)) stop();
    };
    window.addEventListener("popstate", wait);
    window.addEventListener("click", press);
    return () => {
      stop();
      window.removeEventListener("popstate", wait);
      window.removeEventListener("click", press);
    };
  }, []);
}

const withoutHash = (href: string) => href.split("#")[0];

/** 今の URL の画面を、これから Next.js が受け取り終え、しばらくたったら、1 度だけ知らせる。返す関数を呼ぶと、やめる。 */
function watchArrival(onSettled: () => void): () => void {
  const since = performance.now();
  const { pathname, search } = window.location;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const observer = new PerformanceObserver((list) => {
    const arrived = list.getEntries().some(({ name, startTime }) => {
      const url = new URL(name);
      // 画面を受け取る URL には、Next.js が `_rsc` を付ける
      const isScreen = url.searchParams.has("_rsc");
      url.searchParams.delete("_rsc");
      const same = `${url.searchParams}` === `${new URLSearchParams(search)}`;
      return isScreen && startTime >= since && url.pathname === pathname && same;
    });
    if (!arrived) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      observer.disconnect();
      onSettled();
    }, GIVE_UP_MS);
  });
  observer.observe({ type: "resource" });
  return () => {
    clearTimeout(timer);
    observer.disconnect();
  };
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
