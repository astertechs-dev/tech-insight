import { expect, type Page, test } from "@playwright/test";
import { link, tabTo, width } from "./support";

const menu = (page: Page, name: string) => page.locator("summary", { hasText: name });

test("件数を見てから絞り込み、1 つずつ外せる", async ({ page }) => {
  await page.goto("/");

  await link(page, "Backend 252 件").click();
  await expect(page.getByText("252 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await menu(page, "著者").click();
  await link(page, "Sato 26 件").click();
  await expect(page.getByText("26 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await menu(page, "公開した年").click();
  await link(page, "2025 年 9 件").click();
  await expect(page.getByText("9 件を、新しい順に並べています")).toBeVisible();

  const rows = page.getByRole("listitem").filter({ has: page.getByRole("heading") });
  await expect(rows).toHaveCount(9);
  await expect(rows.filter({ hasText: "Backend" }).filter({ hasText: "Sato" })).toHaveCount(9);
  for (const month of await page.getByRole("heading", { level: 3 }).allTextContents()) {
    expect(month).toMatch(/^2025 年/);
  }

  await page.reload();
  await expect(rows).toHaveCount(9);
  await link(page, "Sato を外す").click();
  await expect(page).toHaveURL("/?category=Backend&year=2025");
  await expect(page.getByText("67 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await page.goBack();
  await expect(rows).toHaveCount(9);
  await link(page, "すべて外す").click();
  await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
});

test.describe("絞り込むと、上にあった見出しと図を引っ込めて、記事を見せる", () => {
  const rows = (page: Page) =>
    page.getByRole("group", { name: "一覧" }).getByRole("listitem").filter({ hasText: "DevOps" });

  for (const { name, size, least } of [
    { name: "ノートパソコン", size: { width: 1280, height: 720 }, least: 3 },
    { name: "スマートフォン", size: { width: 390, height: 844 }, least: 1 },
  ]) {
    test(`${name}の画面でも、送らずに、${least} 件以上が見える`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/");

      await link(page, "DevOps 246 件").click();
      await expect(page.getByText("246 件のうち、新しい順に 1〜20 件目")).toBeVisible();
      await expect(link(page, "DevOps 246 件")).toBeFocused();

      const seen = await rows(page).evaluateAll(
        (rows) =>
          rows
            .map((row) => row.getBoundingClientRect())
            .filter(({ top, bottom }) => top >= 0 && bottom <= window.innerHeight).length,
      );
      expect(seen).toBeGreaterThanOrEqual(least);
    });
  }

  test("下まで送ってから選んでも、始めから見せる", async ({ page }) => {
    await page.goto("/");
    // 送ったところを自動で合わせる機能のない、Safari と同じ条件にする
    await page.addStyleTag({ content: "* { overflow-anchor: none }" });
    await menu(page, "公開した年").evaluate((menu) => menu.scrollIntoView());
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);

    await menu(page, "公開した年").click();
    await link(page, /^2025 年/).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("2025 年 の記事");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("質問したあとは、上のものが変わらないので、送ったところに留まる", async ({ page }) => {
    await page.goto("/?q=データベースの検索が遅い");
    await expect(page.getByRole("heading", { name: /近い記事が/ })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 100));

    await link(page, /^Backend/).click();

    await expect(link(page, /^Backend/)).toHaveAttribute("aria-current", "true");
    expect(await page.evaluate(() => window.scrollY)).toBe(100);
  });

  for (const { path, name } of [
    { path: "/?category=DevOps", name: "DevOps 246 件" },
    { path: "/?category=DevOps", name: "DevOps を外す" },
    { path: "/?category=DevOps&year=2025", name: "すべて外す" },
  ]) {
    test(`低い画面で「${name}」を押しても、現在地が画面の中に残る`, async ({ page }) => {
      await page.setViewportSize({ width: 640, height: 360 }); // 1280×720 を 2 倍に拡大した広さ
      await page.goto(path);

      await link(page, name).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("何を解決したいですか？");

      await expect(page.locator(":focus")).toBeInViewport();
    });
  }
});

test("キーボードだけで、絞り込みを選んで外せる", async ({ page }) => {
  await page.goto("/");

  await tabTo(page, "著者");
  await page.keyboard.press("Enter");
  await tabTo(page, "Sato");
  await page.keyboard.press("Enter");
  await expect(page.getByText("120 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await expect(menu(page, "著者")).toBeFocused();

  await tabTo(page, "Sato");
  await page.keyboard.press("Enter");
  await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await expect(page.getByRole("group", { name: "絞り込み" })).toBeFocused();
});

test("開いた一覧の余白を押しても閉じず、Esc キーで閉じる", async ({ page }) => {
  await page.goto("/");
  await menu(page, "著者").click();

  await page.locator("details[open] ul").click({ position: { x: 40, y: 2 } });
  await expect(link(page, "Sato 120 件")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(link(page, "Sato 120 件")).toBeHidden();
});

test("幅 320px の画面で文字を 2 倍に拡大しても、名前と件数が欠けない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?author=Takahashi");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await menu(page, "著者").click();

  const choices = page.getByRole("link").and(page.locator("[aria-label=カテゴリ] *, details *"));
  await expect(choices).toHaveCount(4 + 8);
  const cut = await choices
    .locator("span:not(.sr-only)")
    .evaluateAll((parts) =>
      parts
        .filter((part) => part.scrollWidth > part.clientWidth + 1)
        .map((part) => part.textContent),
    );
  expect(cut).toEqual([]);
  expect(await width(page)).toBe(320);
});

test("幅 320px の画面で、選択肢の名前が長くても、横にはみ出さない", async ({ page }) => {
  const category = "長いカテゴリ".repeat(8);
  const author = "長い著者の名前".repeat(14);
  await page.route("**/api/v1/articles/facets*", (route) =>
    route.fulfill({
      json: {
        categories: [category, "Backend"].map((name) => ({ name, count: 10_000 })),
        authors: [author, "Sato"].map((name) => ({ name, count: 10_000 })),
        years: [{ name: "2025", count: 10_000 }],
      },
    }),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");

  await link(page, "古い順").click(); // ここから先は、ブラウザーが件数を尋ねる
  await link(page, `${category} 10,000 件`).click();
  await expect(link(page, `${category} を外す`)).toBeVisible();
  await menu(page, "著者").click();
  expect(await width(page)).toBe(320);

  await link(page, `${author} 10,000 件`).click();
  await expect(link(page, `${author} を外す`)).toBeVisible();
  expect(await width(page)).toBe(320);
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("開いて選び、外せる", async ({ page }) => {
    await page.goto("/");
    await menu(page, "著者").click();
    await link(page, "Sato 120 件").click();
    await expect(page.getByText("120 件のうち、新しい順に 1〜20 件目")).toBeVisible();

    await link(page, "Sato を外す").click();
    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  });
});
