import { expect, type Page, test } from "@playwright/test";
import { link, tabTo, width } from "./support";

const titles = (page: Page) => page.getByRole("heading", { level: 4 });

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
  await expect(page.getByRole("heading", { name: "古い記事" })).toBeVisible();
  await expect(page.getByText("1,000 件のうち、古い順に 1〜20 件目")).toBeVisible();
  await expect(link(page, "古い順")).toBeFocused();

  await tabTo(page, "次へ");
  await page.keyboard.press("Enter");
  await expect(page.getByText("1,000 件のうち、古い順に 21〜40 件目")).toBeVisible();
  const list = page.getByRole("group", { name: "一覧" });
  await expect(list).toBeFocused();
  await expect(titles(page).first()).toBeInViewport();
});

test("書体が遅れて届いても、見ているものが大きく動かない", async ({ page }) => {
  await page.route("**/*.woff2", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);

  const shift = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        new PerformanceObserver((list) => {
          const shifts = list.getEntries() as (PerformanceEntry & { value: number })[];
          resolve(shifts.reduce((total, { value }) => total + value, 0));
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => resolve(0), 500);
      }),
  );
  expect(shift).toBeLessThan(0.1); // 「良い」とされる CLS の上限
});

test.describe("画面が動き出した直後に押しても、取りこぼさない", () => {
  /** Next.js が URL の変化を見始めるのは、リンクを押せるようになった少しあと。見始める直前に押す。 */
  const pressEarly = (page: Page, selector: string) =>
    page.addInitScript((selector) => {
      Object.defineProperty(window.history, "pushState", {
        configurable: true,
        get: () => History.prototype.pushState,
        set(pushState) {
          document.querySelector<HTMLElement>(selector)?.click();
          Object.defineProperty(window.history, "pushState", { value: pushState, writable: true });
        },
      });
    }, selector);

  test("一覧の条件を変えるリンク", async ({ page }) => {
    await pressEarly(page, 'a[href="/?sort=oldest"]');
    await page.goto("/");

    await expect(page.getByText("1,000 件のうち、古い順に 1〜20 件目")).toBeVisible();
    await expect(page).toHaveURL("/?sort=oldest");
    await page.goBack();
    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  });

  test("最初の画面へ戻るリンク", async ({ page }) => {
    await pressEarly(page, 'header a[href="/"]');
    await page.goto("/?sort=oldest");

    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
    await expect(page).toHaveURL("/");
  });
});

test("もう一度試して受け取れたとき、見ている場所を動かさない", async ({ page }) => {
  await page.goto("/");
  await page.route("**/api/v1/articles?*", (route) => route.abort());
  await link(page, "古い順").click();
  const retry = page.getByRole("button", { name: "もう一度試す" });
  await expect(retry).toBeVisible();

  await page.unrouteAll();
  await retry.click();
  await expect(page.getByText("1,000 件のうち、古い順に 1〜20 件目")).toBeVisible();

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("幅 320px の画面でも、横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?page=25");

  await expect(page.getByText("25 / 50")).toBeVisible();
  expect(await width(page)).toBe(320);
});

test("カテゴリや著者の名前が長くても、隣の列に重ならず、横にもはみ出さない", async ({ page }) => {
  await page.route("**/api/v1/articles?*", async (route) => {
    const response = await route.fetch();
    const list = await response.json();
    for (const article of list.items) {
      article.category = "長いカテゴリ".repeat(8);
      article.author = "長い著者の名前".repeat(14);
    }
    await route.fulfill({ response, json: list });
  });
  await page.goto("/");
  await link(page, "次へ").click();
  await expect(page.getByText("1,000 件のうち、新しい順に 21〜40 件目")).toBeVisible();

  const row = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading") })
    .first();
  const columns = [
    row.getByText(/^長いカテゴリ/),
    row.getByText(/^長い著者/),
    row.getByRole("time"),
  ];
  const boxes = await Promise.all(columns.map((column) => column.boundingBox()));
  const edges = boxes.flatMap((box) => (box ? [box.x, box.x + box.width] : []));
  expect(edges).toHaveLength(6);
  expect(edges).toEqual([...edges].sort((a, b) => a - b));

  await page.setViewportSize({ width: 320, height: 640 });
  expect(await width(page)).toBe(320);
});

test("4 つのカテゴリを、粒の色で見分けられる", async ({ page }) => {
  await page.goto("/");

  const colors = await Promise.all(
    ["AI/ML", "Backend", "DevOps", "Frontend"].map((name) =>
      page
        .getByRole("listitem")
        .filter({ has: page.getByText(name, { exact: true }) })
        .first()
        .locator("[aria-hidden]")
        .first()
        .evaluate((grain) => getComputedStyle(grain).backgroundColor),
    ),
  );
  // 色を決めていないカテゴリは、説明の文と同じ灰色になる
  const gray = await page.getByRole("status").evaluate((text) => getComputedStyle(text).color);
  expect(new Set([...colors, gray]).size).toBe(5);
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
