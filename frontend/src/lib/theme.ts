export type Theme = "light" | "dark";

/** 選んだ配色を覚えておく Cookie。サーバーでも読めるので、最初からその配色で表示できる。 */
export const THEME_COOKIE = "theme";

export function parseTheme(value: string | undefined): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}

/**
 * 今と反対の配色を答える。
 *
 * OS の設定と同じになるときは、何も選んでいない状態（`undefined`）に戻す。
 * あとで OS の設定が変わったら、画面もそれに合わせられるようにするためである。
 */
export function oppositeTheme(chosen: Theme | undefined, system: Theme): Theme | undefined {
  const next = (chosen ?? system) === "dark" ? "light" : "dark";
  return next === system ? undefined : next;
}
