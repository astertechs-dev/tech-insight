import { expect, type Page, test } from "@playwright/test";

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const titles = (page: Page) => page.getByRole("heading", { level: 3 });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });

test("並べ替えとページは URL に残り、再読み込みでも「戻る」でも同じ一覧になる", async ({
  page,
}) => {
  await page.goto("/");
  const newest = await titles(page).allTextContents();

  await link(page, "古い順").click();
  await expect(page).toHaveURL("/?sort=oldest");
  await link(page, "次へ").click();
  await expect(page).toHaveURL("/?sort=oldest&page=2");
  await expect(page.getByText("1,000 件のうち、古い順に 21〜40 件目")).toBeVisible();
  const second = await titles(page).allTextContents();

  await page.reload();
  await expect(titles(page)).toHaveText(second);

  await page.goBack();
  await expect(page.getByText("1,000 件のうち、古い順に 1〜20 件目")).toBeVisible();
  await page.goBack();
  await expect(titles(page)).toHaveText(newest);
});

test("キーボードだけで、並べ替えとページの移動ができる", async ({ page }) => {
  await page.goto("/");

  await tabTo(page, "古い順");
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("古い記事");
  await expect(link(page, "古い順")).toBeFocused();

  await tabTo(page, "次へ");
  await page.keyboard.press("Enter");
  await expect(page.getByText("1,000 件のうち、古い順に 21〜40 件目")).toBeVisible();
  await expect(heading(page)).toBeFocused();
  await expect(heading(page)).toBeInViewport();
});

test("幅 320px の画面でも、横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?page=25");

  await expect(page.getByText("25 / 50")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("並べ替えとページの移動ができる", async ({ page }) => {
    await page.goto("/");
    await link(page, "古い順").click();
    await link(page, "次へ").click();

    await expect(page).toHaveURL("/?sort=oldest&page=2");
    await expect(page.getByText("1,000 件のうち、古い順に 21〜40 件目")).toBeVisible();
  });
});

/** Tab キーだけで、その名前のところまで進む。 */
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    if ((await page.locator(":focus").textContent()) === name) return;
  }
  throw new Error(`Tab キーで「${name}」まで進めない`);
}
