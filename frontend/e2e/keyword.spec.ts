import { expect, type Page, test } from "@playwright/test";
import { box, link, method, mode, near, pathTo, results, rows, scrolled, tabTo } from "./support";

const answer = (page: Page) =>
  page.getByRole("heading", { name: /記事(が .* 件あります|はありません)$/ });

test("1 回の操作でキーワード検索に切り替わり、「戻る」で意味検索に戻る", async ({ page }) => {
  await page.goto(pathTo({ q: "PostgreSQL" }));
  await expect(near(page)).toBeVisible();

  await method(page, "キーワード").click();
  await expect(page).toHaveURL(pathTo({ q: "PostgreSQL", mode: "keyword" }));
  await expect(answer(page)).toHaveText("この語を含む記事が 21 件あります");

  await page.goBack();
  await expect(near(page)).toBeVisible();
  await expect(method(page, "意味")).toHaveAttribute("aria-current", "true");
});

test("ほかの画面から 2 つ戻っても、選んである探し方は、並んでいる記事に合う", async ({ page }) => {
  await page.goto(pathTo({ q: "Redis" }));
  await method(page, "キーワード").click();
  await expect(page).toHaveURL(pathTo({ q: "Redis", mode: "keyword" }));

  await page.goto("/nothing");
  await page.evaluate(() => window.history.go(-2));

  await expect(near(page)).toBeVisible();
  await expect(method(page, "意味")).toHaveAttribute("aria-current", "true");
});

test("一覧の下のほうまで見てから探し方を選んでも、次の答えを上から見られる", async ({ page }) => {
  await page.goto(pathTo({ q: "Redis" }));
  await rows(page).last().scrollIntoViewIfNeeded();
  await method(page, "キーワード").click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("「Redis」を含む記事");
  await expect.poll(() => scrolled(page)).toBe(0);
  await expect(page.locator(":focus")).toHaveId("results");
});

test("一致した語を、題名と本文の中で目立たせる", async ({ page }) => {
  await page.goto("/");
  await mode(page, "キーワード").check();
  await link(page, "vector database").click();

  await expect(answer(page)).toHaveText("すべての語を含む記事が 21 件あります");
  await expect(rows(page)).toHaveCount(20);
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
  await expect(box(page)).toHaveValue("データベース"); // ほかの語に直して、探し直せる

  await link(page, "意味で探す").click();

  await expect(page).toHaveURL(pathTo({ q: "データベース" }));
  await expect(near(page)).toBeVisible();
  await expect(box(page)).toHaveValue("");
  await expect(method(page, "意味")).toHaveAttribute("aria-current", "true");
});

test("キーボードだけで、探し方を選び直せる", async ({ page }) => {
  await page.goto(pathTo({ q: "Redis" }));
  await tabTo(page, method(page, "キーワード"));
  await page.keyboard.press("Enter");
  await expect(answer(page)).toHaveText("この語を含む記事が 19 件あります");

  await tabTo(page, method(page, "意味"));
  await page.keyboard.press("Enter");
  await expect(near(page)).toBeVisible();
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("探し方を選んで探せる", async ({ page }) => {
    await page.goto("/");
    await mode(page, "キーワード").check();
    await box(page).fill("Redis");
    await page.getByRole("button", { name: "探す" }).click();
    await expect(page).toHaveURL(pathTo({ q: "Redis", mode: "keyword" }));
    await expect(answer(page)).toHaveText("この語を含む記事が 19 件あります");

    await method(page, "意味").click();
    await expect(near(page)).toBeVisible();
  });
});
