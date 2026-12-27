import { expect, type Page, type Route, test } from "@playwright/test";
import {
  box,
  current,
  heading,
  link,
  method,
  pathTo,
  reader,
  reload,
  rows,
  scrolled,
} from "./support";

const QUESTION = "デプロイ中にサービスを止めたくない";

const menu = (page: Page, name: string) => page.locator("summary", { hasText: name });

/** 一覧を下のほうまで送り、送った量を答える。 */
async function scrollDown(page: Page, row: number) {
  await rows(page).nth(row).scrollIntoViewIfNeeded();
  const place = await scrolled(page);
  expect(place).toBeGreaterThan(200);
  return place;
}

/** 行を押して、記事が開くのを待つ。開くときに一覧の位置が決まるので、待たずに送ると、始めに戻る。 */
async function open(page: Page, row: number) {
  await rows(page).nth(row).click();
  await expect(heading(page)).toBeVisible();
}

/** 画面を描き終えるまで待つ。開いたときの一覧の位置は、大きさが分かってから決まる。 */
const untilPainted = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));

/** これから尋ねるものの答えを、遅らせる。 */
const slowDown = (page: Page) =>
  page.route("**/api/v1/**", async (route: Route) => {
    await new Promise((done) => setTimeout(done, 1_000));
    await route.continue();
  });

test.describe("「戻る」で帰った一覧の位置", () => {
  test("次の一覧が届く前に続けて選んでも、まだ見ていない一覧は、始めから見せる", async ({
    page,
  }) => {
    await page.goto("/articles");
    const place = await scrollDown(page, 14);
    await slowDown(page);

    await menu(page, "カテゴリ").click();
    await link(page, /^Backend/).click();
    await menu(page, "公開した年").click();
    await link(page, /^2025 年/).click();
    await expect(page.getByText("67 件のうち、新しい順に 1〜20 件目")).toBeVisible();

    await page.goBack();
    await expect(page.getByText("252 件のうち、新しい順に 1〜20 件目")).toBeVisible();
    await expect.poll(() => scrolled(page)).toBe(0);
    await page.goBack();
    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
    await expect.poll(() => scrolled(page)).toBe(place);
  });

  for (const waited of [true, false]) {
    const when = waited ? "次の答えを待っている間" : "次の質問をした直後";
    test(`${when}に戻っても、離れたところを見せる`, async ({ page }) => {
      await page.goto(pathTo({ q: QUESTION }));
      await open(page, 0);
      const place = await scrollDown(page, 14);
      await slowDown(page);

      await method(page, "キーワード").click();
      if (waited) await expect(page.getByText("探しています…")).toBeVisible();
      await page.goBack();

      await expect(reader(page).getByText("いちばん近い記事")).toBeVisible();
      await expect.poll(() => scrolled(page)).toBe(place);
    });
  }

  test("記事を開いたまま次の質問をしてから戻っても、離れたところを見せる", async ({ page }) => {
    await page.goto(pathTo({ q: QUESTION }));
    await open(page, 0);
    const place = await scrollDown(page, 20);

    await box(page).fill("データベースの検索が遅い");
    await box(page).press("Enter");
    await expect(rows(page).first()).toHaveText(/Database/);
    await expect.poll(() => scrolled(page)).toBe(0);

    await page.goBack();
    await expect(rows(page).first()).not.toHaveText(/Database/);
    await expect.poll(() => scrolled(page)).toBe(place);
  });

  test("送り直した後は、再読み込みをしても、編集する画面から戻っても、開いている記事の行が見える", async ({
    page,
  }) => {
    await page.goto("/articles");
    await open(page, 1);
    const place = await scrollDown(page, 19);
    await link(page, "次へ").click();
    await expect(page.getByText("新しい順に 21〜40 件目")).toBeVisible();
    await page.goBack();
    await expect.poll(() => scrolled(page)).toBe(place);
    await current(page).scrollIntoViewIfNeeded();

    await reload(page);
    await expect(current(page)).toBeInViewport({ ratio: 1 });

    await link(page, "編集").click();
    await expect(page.getByRole("heading", { name: /を編集$/, level: 1 })).toBeVisible();
    await page.goBack();
    await expect(current(page)).toBeVisible();
    await untilPainted(page);
    await expect(current(page)).toBeInViewport({ ratio: 1 });
  });
});

test("同じ質問をもう一度すると、記事を開いていてもいなくても、始めから見せる", async ({ page }) => {
  await page.goto(pathTo({ q: QUESTION }));
  await scrollDown(page, 14);
  await box(page).fill(QUESTION);
  await box(page).press("Enter");
  await expect.poll(() => scrolled(page)).toBe(0);

  const asks = [
    () => box(page).press("Enter"),
    () => method(page, "意味").click(), // 今の探し方を、もう一度選ぶ
  ];
  for (const ask of asks) {
    await open(page, 12);
    await scrollDown(page, 14);
    await box(page).fill(QUESTION);
    await ask();
    await expect.poll(() => scrolled(page)).toBe(0);
  }
});

test("開いている記事の行をもう一度押しても、一覧を動かさない", async ({ page }) => {
  await page.goto(pathTo({ q: QUESTION }));
  const place = await scrollDown(page, 14);
  await rows(page).nth(12).click();
  await rows(page).nth(12).click();
  await expect.poll(() => scrolled(page)).toBe(place);
});

test("一覧が隠れる幅で次の記事へ進んでから、幅を戻しても、開いている記事の行が見える", async ({
  page,
}) => {
  const wide = { width: 1180, height: 820 }; // タブレットを横に持ったとき
  await page.setViewportSize(wide);
  await page.goto("/articles");
  await scrollDown(page, 10);
  await rows(page).nth(6).click();

  await page.setViewportSize({ width: wide.height, height: wide.width });
  for (let i = 0; i < 9; i++) {
    const { pathname } = new URL(page.url());
    await link(page, "次の記事").click();
    await expect(page).not.toHaveURL(new RegExp(`${pathname}$`));
  }
  await page.setViewportSize(wide);

  await expect(current(page)).toBeInViewport({ ratio: 1 });
});
