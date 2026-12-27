import { languageOf } from "@/lib/article";
import type { Spot } from "./spot";

/** 開いている記事が、一覧の何件目かを伝える。前後の記事へ移ったときは、どの記事になったのかを読み上げる。 */
export function SpotLabel({ spot }: { spot: Spot | undefined }) {
  return (
    <p
      aria-live="polite"
      className="mt-6 mb-2 text-ui font-semibold break-keep text-link tabular-nums empty:mb-0"
    >
      {spot && (
        <>
          {spot.nearest ? "いちばん近い記事" : `${spot.group} `}
          {!spot.nearest && (
            <span aria-hidden className="whitespace-nowrap">
              {spot.number.toLocaleString("ja-JP")} / {spot.total.toLocaleString("ja-JP")}
            </span>
          )}
          <span className="sr-only">
            {spot.nearest && "、"}
            {spot.near === false && "全体の "}
            {spot.total.toLocaleString("ja-JP")} 件のうち {spot.number.toLocaleString("ja-JP")}{" "}
            件目、
            <span lang={languageOf(spot.article.title)}>{spot.article.title}</span>
          </span>
        </>
      )}
    </p>
  );
}
