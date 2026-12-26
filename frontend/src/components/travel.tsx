"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect } from "react";
import { isExploring } from "@/lib/conditions";
import { reload } from "@/lib/reload";

/** この文書の印。再読み込みすると変わる */
const opened = performance.timeOrigin;

/** 記事を探して読む画面の組み立て。Next.js が履歴に残したものを、その画面を見せている間だけ持つ */
let built: object | undefined;

/** Next.js が「戻る」を受け始めたか */
let listening = false;

/**
 * 記事を探して読む画面の間を、開き直さずに移る。
 *
 * Next.js は、`pushState` と `replaceState` を差し替えて URL の変化を知り、履歴に残っている組み立てから画面を描く。
 */
export function changeUrl(how: "pushState" | "replaceState", href: string) {
  if (isExploring(window.location.pathname)) return window.history[how]({ opened }, "", href);
  // 記事を書く画面などへ戻る途中。履歴に残っているのは、その画面の組み立て
  History.prototype[how].call(window.history, null, "", href);
  followUrl();
}

/** ブラウザーが変えた URL に、今の画面のまま追いつく。 */
function followUrl() {
  const { chosen, left } = window.history.state ?? {};
  // ほかの画面の組み立てが残っていると、Next.js が受け取り直すので、先に、今の画面のものに替える
  History.prototype.replaceState.call(window.history, built, "");
  window.history.replaceState({ opened, chosen, left }, "", window.location.href);
}

/** 開き直している途中か。その間に「戻る」が押されると、取りやめになるので、もう一度開き直す */
let reopening = false;

/** 今の URL で開き直す。履歴に組み立てが残っていると、Next.js も画面を受け取り直し、後からその URL へ移すので、消しておく。 */
function reopen() {
  reopening = true;
  const { chosen, left } = window.history.state ?? {};
  History.prototype.replaceState.call(window.history, { chosen, left }, "");
  reload();
}

/**
 * 開き直した画面か。`useInPlace` が文書の印を付けるまでの間に、確かめる。
 *
 * 初めて開いた画面と、Next.js のリンクで開いた画面でも `true` になる。どちらにも、離れたときの位置は残っていない。
 */
export const isReopened = () => window.history.state?.opened === undefined;

/**
 * 「戻る」や「進む」を続けて押しても、画面が URL に追いつくようにする。どの画面にも置く。
 *
 * Next.js は、再読み込みする前に見せた画面を、受け取り直してから見せる。`changeUrl` で移った画面は、履歴に残した
 * 組み立てが URL と合わないので、受け取る途中でもう一度押すと、前の画面のまま止まる。そこで、Next.js より先に受けて、
 * 今の画面のまま移るか、リンクを押したときと同じように、URL から受け取り直す。
 */
export function Travel() {
  const router = useRouter();
  const travel = useEffectEvent((event: PopStateEvent) => {
    if (reopening) reopen();
    else if (built && isExploring(window.location.pathname)) followUrl();
    else if (!listening || isUnseen()) router.replace(window.location.href, { scroll: false });
    else return; // Next.js に任せる
    event.stopImmediatePropagation();
  });

  useLayoutEffect(() => {
    if (hasMoved()) reopen();
    window.addEventListener("popstate", travel, { capture: true });
    return () => {
      window.removeEventListener("popstate", travel, { capture: true });
      reopening = false;
    };
  }, []);

  // Next.js も、画面のすべての部品の準備ができたときに、受け始める
  useEffect(() => {
    listening = true;
    return () => void (listening = false);
  }, []);

  return null;
}

/** 今の URL は、記事を探して読む画面のうち、この文書ではまだ見せていないものか */
function isUnseen() {
  return isExploring(window.location.pathname) && window.history.state?.opened !== opened;
}

/** 画面が動き出す前に、「戻る」や「進む」が押されていたか。文書を読み込んだときの URL と比べる。 */
function hasMoved() {
  const [loaded] = performance.getEntriesByType("navigation");
  return loaded && screenOf(loaded.name) !== screenOf(window.location.href);
}

/** 記事を探して読む画面で、URL が変わったら、開き直さずに中身を入れ替えられるようにする。 */
export function useInPlace() {
  const shown = `${usePathname()}?${useSearchParams()}`;
  const catchUp = useEffectEvent(() => {
    if (reopening || screenOf(window.location.href) === shown) return;
    if (isExploring(window.location.pathname)) followUrl(); // ほかの画面へは、Next.js が移している
  });

  // 描くたびに確かめる。今と同じ画面へのリンクを押しても、Next.js が履歴を書き直し、印が消える
  useLayoutEffect(() => {
    if (reopening || screenOf(window.location.href) !== shown) return;
    built = window.history.state;
    // リンクで開いた画面と、再読み込みした画面には、この文書の印がない
    if (window.history.state?.opened !== opened) {
      History.prototype.replaceState.call(window.history, { ...built, opened }, "");
    }
  });
  useLayoutEffect(() => () => void (built = undefined), []);

  useEffect(() => {
    // Next.js が URL の変化を見始めるのは、すべての部品の準備ができた後。その前に変わっていたら、知らせる
    const timer = setTimeout(catchUp);
    return () => clearTimeout(timer);
  }, []);
}

/** URL のうち、画面を決めるところ */
function screenOf(href: string) {
  const { pathname, searchParams } = new URL(href);
  return `${pathname}?${searchParams}`;
}
