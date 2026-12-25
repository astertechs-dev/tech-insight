import { expect, type Page } from "@playwright/test";
import { back, current, heading, link, reader, rows, tabTo, test, top } from "./support";

const related = (page: Page) => page.getByRole("complementary", { name: "関連する記事" });
/** 選んだ記事のものが届くまで待つ。それまでは、前に見えていた記事のものが残っている */
const settled = async (page: Page, open: () => Promise<void>) => {
  const arrived = page.waitForResponse(/\/related$/);
  await open();
  await arrived;
  await expect(related(page).locator("[aria-busy=true]")).toHaveCount(0);
};
/** その見出しの下に並んだ記事のリンク */
const under = (page: Page, name: "内容の近い記事" | "同じ内容の記事") =>
  related(page)
    .locator("section", { has: page.getByRole("heading", { name }) })
    .getByRole("link");
const body = (page: Page) => reader(page).locator(".prose");

test("本文の下に、絵の付いた近い記事を並べ、選んで読み、一覧の元の行に戻れる", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/articles?sort=oldest");
  const row = rows(page).nth(11);
  await row.scrollIntoViewIfNeeded();
  await settled(page, () => row.click());

  await expect(under(page, "内容の近い記事")).toHaveCount(3);
  const next = under(page, "内容の近い記事").nth(1);
  const [text, card] = [await body(page).boundingBox(), await next.boundingBox()];
  expect(card!.y).toBeGreaterThan(text!.y + text!.height);
  const name = await next.textContent();
  await next.click();

  await expect(heading(page)).toHaveText(name!);
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await expect(page).toHaveURL(/\/articles\/\d+\?sort=oldest$/);
  await expect(reader(page)).toBeFocused();
  await expect(rows(page)).toHaveCount(20);
  await expect(current(page)).toHaveCount(0); // 横の一覧にはない記事

  await back(page);
  await expect(page.locator(":focus")).toHaveId("results");
});

test("キーボードだけで、いちばん下の記事まで進んで開け、「戻る」と元の場所に戻る", async ({
  page,
}) => {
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
  await expect(reader(page).locator("footer")).toContainText("Nakamura");
  await expect(heading(page)).toHaveText(name!);
  await expect(reader(page)).toBeFocused();
  await expect(heading(page)).toBeInViewport({ ratio: 1 });

  await page.goBack();
  await expect(last).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 0.98 });
});

test("狭い画面でも、「戻る」と、選んだところから続けて探せる", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.clock.install();
  await page.goto("/articles");
  const row = rows(page).nth(11);
  await row.scrollIntoViewIfNeeded();
  const height = await top(row);
  await settled(page, () => row.click());

  const next = under(page, "内容の近い記事").nth(2);
  const name = await next.textContent();
  await next.click();
  await expect(heading(page)).toHaveText(name!);
  await expect(heading(page)).toBeInViewport({ ratio: 1 });

  await page.clock.fastForward("30:00"); // 長い記事を読む間
  await page.goBack();
  await expect(next).toBeFocused();
  await expect(next).toBeInViewport();

  await page.goForward();
  await expect(heading(page)).toHaveText(name!);
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await link(page, "一覧に戻る").click();
  await expect(row).toBeFocused();
  expect(Math.abs((await top(row)) - height)).toBeLessThan(2);
});

test("近い記事から戻ったあと、前後の記事へ移って戻ると、記事の始めから読める", async ({ page }) => {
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
  await expect(reader(page)).toBeFocused();
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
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
