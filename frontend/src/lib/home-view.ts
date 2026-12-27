/** はじめの画面での、新しい記事の並べ方 */
export type HomeView = "cards" | "list";

/** 選んだ並べ方を覚えておく Cookie。サーバーでも読めるので、最初からその並べ方で表示できる。 */
export const HOME_VIEW_COOKIE = "home-view";

export function parseHomeView(value: string | undefined): HomeView {
  return value === "list" ? "list" : "cards";
}
