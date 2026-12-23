import { expect, type Page } from "@playwright/test";
import { heading, link, reader, rows, tabTo, test, top } from "./support";

const related = (page: Page) => page.getByRole("complementary", { name: "関連する記事" });
/** その見出しの下に並んだ記事のリンク */
const under = (page: Page, name: "内容の近い記事" | "同じ内容の記事") =>
  related(page)
    .locator("section", { has: page.getByRole("heading", { name }) })
    .getByRole("link");
const body = (page: Page) => reader(page).locator(".prose");

test.describe("本文の横に並べられる画面", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("近い記事を選んで読み、閉じると、一覧の元の行に戻れる", async ({ page }) => {
    await page.goto("/?sort=oldest");
    const row = rows(page).nth(11);
    await row.scrollIntoViewIfNeeded();
    const height = await top(row);
    await row.click();

    const next = under(page, "内容の近い記事").nth(1);
    const [text, column] = [await body(page).boundingBox(), await next.boundingBox()];
    expect(column!.x).toBeGreaterThan(text!.x + text!.width);
    const name = await next.textContent();
    await next.click();

    await expect(heading(page)).toHaveText(name!);
    await expect(page).toHaveURL(/\/articles\/\d+\?sort=oldest$/);
    await expect(reader(page)).toBeFocused();
    await expect(rows(page)).toHaveCount(20);
    await expect(page.locator('a[aria-current="page"][id]')).toHaveCount(0); // 横の一覧にはない記事

    await link(page, "記事を閉じる").click();
    await expect(row).toBeFocused();
    expect(Math.abs((await top(row)) - height)).toBeLessThan(2);
  });

  test("長い記事の途中でも、本文を動かさずに、横の下のほうまで見られる", async ({ page, post }) => {
    const paragraph = "Distributed caching strategies for GraphQL.\n\n";
    await page.setViewportSize({ width: 1440, height: 400 });
    await page.goto(await post("長い記事", paragraph.repeat(60)));
    const articles = under(page, "内容の近い記事");
    await expect(articles).toHaveCount(5, { timeout: 20_000 }); // 投稿した記事の意味を調べ終えるのを待つ
    await page.evaluate(() => window.scrollTo(0, 800));

    const name = related(page).getByRole("heading").first();
    await expect(name).toBeInViewport({ ratio: 1 });
    const band = await link(page, "記事を閉じる").boundingBox();
    expect(await top(name)).toBeGreaterThan(band!.y + band!.height);

    const place = await top(body(page));
    const column = await related(page).boundingBox();
    await page.mouse.move(column!.x + 20, column!.y + 100);
    await page.mouse.wheel(0, 500);
    await expect(articles.last()).toBeInViewport({ ratio: 1 });
    expect(await top(body(page))).toBe(place);
  });

  test("並びきらない低い画面でも、キーボードだけで、いちばん下の記事まで進んで開ける", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 500 });
    await page.goto("/articles/940");
    const name = await heading(page).textContent();
    const row = related(page).getByRole("listitem").last();
    const last = row.getByRole("link");
    await expect(last).not.toBeInViewport();

    await reader(page).focus();
    await tabTo(page, last);
    await expect(row).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL("/articles/903");
    await expect(reader(page).locator("header")).toContainText("Nakamura");
    await expect(heading(page)).toHaveText(name!);
    await expect(reader(page)).toBeFocused();
    await expect(under(page, "内容の近い記事").first()).toBeInViewport({ ratio: 1 });

    await page.goBack();
    await expect(last).toBeFocused();
    await expect(row).toBeInViewport({ ratio: 1 });
  });
});

test("狭い画面では本文の下に並び、「戻る」と、選んだところから続けて探せる", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.clock.install();
  await page.goto("/");
  const row = rows(page).nth(11);
  await row.scrollIntoViewIfNeeded();
  const height = await top(row);
  await row.click();

  const next = under(page, "内容の近い記事").nth(3);
  const [text, name] = [await body(page).boundingBox(), await next.textContent()];
  expect(await top(next)).toBeGreaterThan(text!.y + text!.height);
  await next.click();
  await expect(heading(page)).toHaveText(name!);
  await expect(heading(page)).toBeInViewport({ ratio: 1 });

  await page.clock.fastForward("30:00"); // 長い記事を読む間
  await page.goBack();
  await expect(next).toBeFocused();
  await expect(next).toBeInViewport({ ratio: 1 });

  await page.goForward();
  await expect(heading(page)).toHaveText(name!);
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await link(page, "記事を閉じる").click();
  await expect(row).toBeFocused();
  expect(Math.abs((await top(row)) - height)).toBeLessThan(2);
});

test("下から Shift+Tab で戻っても、選んでいる記事が、上に留まる帯に隠れない", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("/articles/940");
  const articles = await related(page).getByRole("listitem").all();
  await articles.at(-1)!.getByRole("link").focus();
  const band = await link(page, "記事を閉じる").boundingBox();
  expect(band!.y).toBeLessThan(10); // 上に留まっている

  for (const article of articles.reverse()) {
    await expect(article.getByRole("link")).toBeFocused();
    expect(await top(article)).toBeGreaterThan(band!.y + band!.height);
    await page.keyboard.press("Shift+Tab");
  }
});

test("近い記事から戻ったあと、帯のボタンで前後へ移って戻っても、現在地はボタンに残る", async ({
  page,
}) => {
  await page.goto("/articles/940");
  const name = await heading(page).textContent();
  const chosen = under(page, "内容の近い記事").first();
  await chosen.click();
  await expect(heading(page)).not.toHaveText(name!);
  await page.goBack();
  await expect(chosen).toBeFocused();

  await link(page, "次の記事").click();
  await expect(heading(page)).not.toHaveText(name!);
  await page.goBack();
  await expect(heading(page)).toHaveText(name!);
  await expect(link(page, "次の記事")).toBeFocused();
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("近い記事を選んで読める", async ({ page }) => {
    await page.goto("/articles/940?category=Backend");
    const next = under(page, "内容の近い記事").first();
    const name = await next.textContent();
    await next.click();

    await expect(page).toHaveURL("/articles/646?category=Backend");
    await expect(heading(page)).toHaveText(name!);
  });
});
