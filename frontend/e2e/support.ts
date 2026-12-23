import type { Locator, Page } from "@playwright/test";

export const pathTo = (conditions: Record<string, string>) =>
  `/?${new URLSearchParams(conditions)}`;

export const link = (page: Page, name: string | RegExp) =>
  page.getByRole("link", { name, exact: true });

/** 探したいことを書く欄 */
export const box = (page: Page) => page.getByRole("searchbox", { name: "解決したいこと" });
export const mode = (page: Page, name: "意味" | "キーワード") => page.getByRole("radio", { name });

export const results = (page: Page) => page.getByRole("region", { name: "記事" });
/** 探した記事の題名 */
export const titles = (page: Page) => results(page).getByRole("heading", { level: 3 });
/** 意味で探した答え。件数は、計算する機械のわずかな違いで 1 件ほど変わりうるので、決め打ちにしない */
export const near = (page: Page) =>
  page.getByRole("heading", { name: /^近い記事が \d+ 件あります$/ });

/** 画面の中身の幅。見えている幅より大きければ、横にはみ出している */
export const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

/** Tab キーだけで、その部品か、その文字で始まるところまで進む。 */
export async function tabTo(page: Page, target: Locator | string) {
  const focused = page.locator(":focus");
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const arrived =
      typeof target === "string"
        ? (await focused.textContent())?.startsWith(target)
        : (await target.and(focused).count()) > 0;
    if (arrived) return;
  }
  throw new Error(`Tab キーで ${target} まで進めない`);
}
