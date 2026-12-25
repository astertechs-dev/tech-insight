import { useSyncExternalStore } from "react";
import { HOME_VIEW_COOKIE, type HomeView, parseHomeView } from "@/lib/home-view";

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

/** この画面で選んだもの。Cookie に残せない設定でも、開いている間は切り替えられるようにする */
let chosen: HomeView | undefined;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function chosenView(): HomeView {
  const prefix = `${HOME_VIEW_COOKIE}=`;
  const pair = document.cookie.split("; ").find((pair) => pair.startsWith(prefix));
  return pair ? parseHomeView(pair.slice(prefix.length)) : (chosen ?? parseHomeView(undefined));
}

export function chooseHomeView(view: HomeView) {
  chosen = view;
  document.cookie = `${HOME_VIEW_COOKIE}=${view}; path=/; max-age=${YEAR_IN_SECONDS}; samesite=lax`;
  listeners.forEach((listener) => listener());
}

/**
 * 今の並べ方。記事を開いて戻ってきても、選んだものが残る。
 *
 * @param initial サーバーで読んだ並べ方。画面が動き出すまでは、これに合わせる
 */
export function useHomeView(initial: HomeView): HomeView {
  return useSyncExternalStore(subscribe, chosenView, () => initial);
}
