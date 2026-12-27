import { expect, type Page, test } from "@playwright/test";
import { link, method, rows, scrolled, tabTo, width } from "./support";

const menu = (page: Page, name: string) => page.locator("summary", { hasText: name });

test("件数を見てから絞り込み、1 つずつ外せる", async ({ page }) => {
  await page.goto("/");

  await link(page, "Backend 252 件").click();
  await expect(page).toHaveURL("/articles?category=Backend");
  await expect(page.getByText("252 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await menu(page, "著者").click();
  await link(page, "Sato 26 件").click();
  await expect(page.getByText("26 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await menu(page, "公開した年").click();
  await link(page, "2025 年 9 件").click();
  await expect(page.getByText("9 件を、新しい順に並べています")).toBeVisible();

  await expect(rows(page)).toHaveCount(9);
  const dates = page.getByRole("listitem").filter({ has: page.getByRole("heading") });
  for (const row of await dates.allTextContents()) expect(row).toMatch(/Backend2025\//);

  await page.reload();
  await expect(rows(page)).toHaveCount(9);
  await link(page, "Sato を外す").click();
  await expect(page).toHaveURL("/articles?category=Backend&year=2025");
  await expect(page.getByText("67 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await page.goBack();
  await expect(rows(page)).toHaveCount(9);
  await link(page, "すべて外す").click();
  await expect(page).toHaveURL("/articles");
  await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
});

test.describe("絞り込むと、始めから見せる", () => {
  for (const { name, size, least } of [
    { name: "ノートパソコン", size: { width: 1280, height: 720 }, least: 4 },
    { name: "スマートフォン", size: { width: 390, height: 844 }, least: 4 },
  ]) {
    test(`${name}の画面でも、送らずに、${least} 件以上が見える`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/");

      await link(page, "DevOps 246 件").click();
      await expect(page.getByText("246 件のうち、新しい順に 1〜20 件目")).toBeVisible();
      await expect(page.locator(":focus")).toHaveId("results"); // 押したものは、なくなっている

      const form = (await page.getByRole("search").boundingBox())!;
      const seen = await rows(page).evaluateAll(
        (rows, bottom) =>
          rows
            .map((row) => row.closest("li")!.getBoundingClientRect())
            .filter((row) => row.top >= 0 && row.bottom <= bottom).length,
        form.y,
      );
      expect(seen).toBeGreaterThanOrEqual(least);
    });
  }

  test("一覧を下まで送ってから選んでも、始めの記事が見え、「戻る」と、送ったところに戻る", async ({
    page,
  }) => {
    await page.goto("/articles");
    await rows(page).first().click(); // 開いた記事の行が見えていなくても、送ったところを優先する
    await rows(page).last().scrollIntoViewIfNeeded();
    const before = await scrolled(page);
    expect(before).toBeGreaterThan(300);

    await menu(page, "公開した年").click();
    await link(page, /^2025 年/).click();

    await expect(page.getByRole("heading", { name: "2025 年 の記事" })).toBeVisible();
    await expect.poll(() => scrolled(page)).toBe(0);

    await page.goBack();
    await expect(page.getByRole("heading", { name: "すべての記事" })).toBeVisible();
    await expect.poll(() => scrolled(page)).toBe(before);
  });

  for (const { path, name } of [
    { path: "/articles?category=DevOps", name: "DevOps を外す" },
    { path: "/articles?category=DevOps&year=2025", name: "すべて外す" },
  ]) {
    test(`低い画面で「${name}」を押しても、現在地が画面の中に残る`, async ({ page }) => {
      await page.setViewportSize({ width: 640, height: 360 }); // 1280×720 を 2 倍に拡大した広さ
      await page.goto(path);

      await link(page, name).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("すべての記事");

      await expect(page.locator(":focus")).toBeInViewport();
    });
  }
});

test("質問した答えも、カテゴリで絞り込める。近い記事のないカテゴリは選べない", async ({ page }) => {
  await page.goto("/?q=デプロイ中にサービスを止めたくない");
  await menu(page, "カテゴリ").click();
  await expect(link(page, /^DevOps \d+ 件$/)).toBeVisible();
  await expect(link(page, /^Frontend/)).toHaveCount(0);
  await expect(method(page, "意味")).toBeVisible();
});

test("キーボードだけで、絞り込みを選んで外せる", async ({ page }) => {
  await page.goto("/articles");

  await tabTo(page, "著者");
  await page.keyboard.press("Enter");
  await tabTo(page, "Sato");
  await page.keyboard.press("Enter");
  await expect(page.getByText("120 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await expect(menu(page, "著者")).toBeFocused();

  await tabTo(page, "Sato");
  await page.keyboard.press("Enter");
  await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  await expect(page.getByRole("group", { name: "絞り込み", exact: true })).toBeFocused();
});

test("開いた一覧の余白を押しても閉じず、Esc キーで閉じる", async ({ page }) => {
  await page.goto("/articles");
  await menu(page, "著者").click();

  await page.locator("details[open] ul").click({ position: { x: 40, y: 2 } });
  await expect(link(page, "Sato 120 件")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(link(page, "Sato 120 件")).toBeHidden();
});

test("幅 320px の画面で文字を 2 倍に拡大しても、名前と件数が欠けない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/articles?author=Takahashi");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await menu(page, "著者").click();

  const choices = page.getByRole("link").and(page.locator("details *"));
  await expect(choices).toHaveCount(8);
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
  await page.goto("/articles");

  await link(page, "古い順").click(); // ここから先は、ブラウザーが件数を尋ねる
  await menu(page, "カテゴリ").click();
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
    await page.goto("/articles");
    await menu(page, "著者").click();
    await link(page, "Sato 120 件").click();
    await expect(page.getByText("120 件のうち、新しい順に 1〜20 件目")).toBeVisible();

    await link(page, "Sato を外す").click();
    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  });
});
