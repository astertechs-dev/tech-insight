import type { Locator, Page } from "@playwright/test";

export const link = (page: Page, name: string | RegExp) =>
  page.getByRole("link", { name, exact: true });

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
