import type { Page } from "@playwright/test";

export const link = (page: Page, name: string | RegExp) =>
  page.getByRole("link", { name, exact: true });

/** 画面の中身の幅。見えている幅より大きければ、横にはみ出している */
export const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

/** Tab キーだけで、その文字で始まるところまで進む。 */
export async function tabTo(page: Page, text: string) {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    if ((await page.locator(":focus").textContent())?.startsWith(text)) return;
  }
  throw new Error(`Tab キーで「${text}」まで進めない`);
}
