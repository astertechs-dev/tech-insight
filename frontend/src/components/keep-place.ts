import { useLayoutEffect, useRef } from "react";

/**
 * 要素が画面から消えるとき、その中を操作していた人の現在地を、外側に残す。
 *
 * 何もしないと、現在地はページ全体に戻り、どこを操作していたのかが分からなくなる。
 * 移す先は、`tabIndex` の付いた、いちばん近い外側の要素にする。
 */
export function useKeepPlace<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element?.contains(document.activeElement)) {
        element.parentElement?.closest<HTMLElement>("[tabindex]")?.focus();
      }
    };
  }, []);

  return ref;
}
