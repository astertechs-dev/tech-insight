import { expect, type Page, test } from "@playwright/test";
import { box, link, mode, near, pathTo, results, tabTo, titles } from "./support";

const answer = (page: Page) => page.getByRole("heading", { level: 2 }).first();

test("1 回の操作でキーワード検索に切り替わり、「戻る」で意味検索に戻る", async ({ page }) => {
  await page.goto(pathTo({ q: "PostgreSQL" }));
  await expect(near(page)).toBeVisible();

  await mode(page, "キーワード").check();
  await expect(page).toHaveURL(pathTo({ q: "PostgreSQL", mode: "keyword" }));
  await expect(answer(page)).toHaveText("この語を含む記事が 21 件あります");

  await page.goBack();
  await expect(near(page)).toBeVisible();
  await expect(mode(page, "意味")).toBeChecked();
});

test("ほかの画面から 2 つ戻っても、選んである探し方は、並んでいる記事に合う", async ({ page }) => {
  await page.goto(pathTo({ q: "Redis" }));
  await mode(page, "キーワード").check();
  await expect(page).toHaveURL(pathTo({ q: "Redis", mode: "keyword" }));

  await page.goto("/nothing");
  await page.evaluate(() => window.history.go(-2));

  await expect(near(page)).toBeVisible();
  await expect(mode(page, "意味")).toBeChecked();
});

test("一覧の下のほうで探し方を選んでも、次の画面を上から見られる", async ({ page }) => {
  for (const [written, heading] of [
    ["Redis", "「Redis」を含む記事"],
    ["", "何を解決したいですか？"], // 質問を消したので、一覧に戻る
  ] as const) {
    await page.goto(pathTo({ q: "Redis" }));
    await titles(page).last().scrollIntoViewIfNeeded();
    await box(page).fill(written);
    await mode(page, "キーワード").check();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(mode(page, "キーワード")).toBeFocused();
  }
});

test("一致した語を、題名と本文の中で目立たせる", async ({ page }) => {
  await page.goto("/");
  await mode(page, "キーワード").check();
  await link(page, "vector database").click();

  await expect(answer(page)).toHaveText("すべての語を含む記事が 21 件あります");
  await expect(titles(page)).toHaveCount(20);
  const first = page.getByRole("group", { name: "一覧" }).getByRole("listitem").first();
  await expect(first.locator("mark")).toHaveText(["Vector", "Database", "Vector", "Database"]);
});

test("狭い画面で文字を 2 倍に拡大しても、本文の一致した語は隠れない", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(pathTo({ q: "Redis", mode: "keyword" }));
  await page.addStyleTag({ content: "html { font-size: 200% }" });

  const matches = results(page).locator("p mark");
  await expect(matches).not.toHaveCount(0);
  const hidden = await matches.evaluateAll((marks) =>
    marks.filter((mark) => {
      const text = mark.closest("p")!.getBoundingClientRect();
      return mark.getBoundingClientRect().bottom > text.bottom;
    }),
  );
  expect(hidden).toHaveLength(0);
});

test("見つからなければ、同じ言葉のまま、意味で探せる", async ({ page }) => {
  await page.goto(pathTo({ q: "データベース", mode: "keyword" }));
  await expect(answer(page)).toHaveText("この語を含む記事はありません");

  await link(page, "意味で探す").click();

  await expect(page).toHaveURL(pathTo({ q: "データベース" }));
  await expect(near(page)).toBeVisible();
  await expect(mode(page, "意味")).toBeChecked();
});

test("キーボードだけで、探し方を選び直せる", async ({ page }) => {
  await page.goto(pathTo({ q: "Redis" }));
  await tabTo(page, mode(page, "意味"));

  await page.keyboard.press("ArrowRight");
  await expect(answer(page)).toHaveText("この語を含む記事が 19 件あります");
  await expect(mode(page, "キーワード")).toBeFocused();

  await page.keyboard.press("ArrowLeft");
  await expect(near(page)).toBeVisible();
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("探し方を選んで探せる", async ({ page }) => {
    await page.goto(pathTo({ category: "Backend" }));
    await box(page).fill("Redis");
    await mode(page, "キーワード").check();
    await page.getByRole("button", { name: "探す" }).click();

    await expect(page).toHaveURL(pathTo({ q: "Redis", mode: "keyword", category: "Backend" }));
    await expect(answer(page)).toHaveText("この語を含む記事が 19 件あります");
  });
});
