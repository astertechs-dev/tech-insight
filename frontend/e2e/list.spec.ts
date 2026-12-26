import { expect, type Locator, type Page, test } from "@playwright/test";
import { deferred } from "@/test/deferred";
import {
  cards,
  heading,
  link,
  reader,
  results,
  rows,
  scrolled,
  tabTo,
  width,
  view,
} from "./support";

const titles = (page: Page) => rows(page);

test("並べ替えとページは URL に残り、再読み込みでも「戻る」でも同じ一覧になる", async ({
  page,
}) => {
  await page.goto("/articles");
  const newest = await titles(page).allTextContents();

  await link(page, "古い順").click();
  await expect(page).toHaveURL("/articles?sort=oldest");
  await link(page, "次へ").click();
  await expect(page).toHaveURL("/articles?sort=oldest&page=2");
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
  await page.goto("/articles");

  await tabTo(page, "古い順");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "古い順" })).toHaveAttribute("aria-current", "true");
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
  await page.goto("/articles");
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
    await pressEarly(page, 'a[href="/articles?sort=oldest"]');
    await page.goto("/articles");

    await expect(page.getByText("1,000 件のうち、古い順に 1〜20 件目")).toBeVisible();
    await expect(page).toHaveURL("/articles?sort=oldest");
    await page.goBack();
    await expect(page.getByText("1,000 件のうち、新しい順に 1〜20 件目")).toBeVisible();
  });

  test("最初の画面へ戻るリンク", async ({ page }) => {
    await pressEarly(page, 'header a[href="/"]');
    await page.goto("/articles?sort=oldest");

    await expect(cards(page)).toHaveCount(9);
    await expect(page).toHaveURL("/");
  });
});

test.describe("再読み込みの後に戻っても、画面が URL に追いつく", () => {
  const count = (page: Page, shown: string) =>
    expect(page.getByText(`1,000 件のうち、${shown} 件目`)).toBeVisible();
  const writing = (page: Page) =>
    expect(page.getByRole("heading", { name: "記事を書く", level: 1 })).toBeVisible();

  /** Next.js が、次の画面を受け取る通信 */
  const NEXT_SCREEN = /[?&]_rsc=/;
  /** Next.js が、次の画面を受け取れないようにする。受け取りを待たずに移ることを確かめる */
  const cut = (page: Page) => page.route(NEXT_SCREEN, () => {});

  /** これからの通信を、始めの `passing` 回を除いて、止めておく。答えた関数を呼ぶと、まとめて届ける */
  async function hold(page: Page, url: string | RegExp, passing = 0) {
    const delivered = deferred<void>();
    await page.route(url, async (route) => {
      // Next.js は、見えているリンクの先も、前もって少し受け取る
      const ahead = route.request().headers()["next-router-prefetch"];
      if (!ahead && passing-- <= 0) await delivered.promise;
      await route.continue();
    });
    return () => delivered.resolve();
  }

  /** 再読み込みし、Next.js が URL の変化を見始めるまで待つ */
  async function reload(page: Page) {
    await page.reload();
    await page.waitForFunction(() => Object.hasOwn(window.history, "replaceState"));
  }

  /** 画面が追いつくのを待たずに、続けて 2 回戻る */
  async function goBackTwice(page: Page) {
    await page.goBack({ waitUntil: "commit" });
    await page.goBack({ waitUntil: "commit" });
  }

  /** 古い順の 1 ページ目を離れたときに、一覧を送っていた量 */
  let place: number;

  // 書く画面、新しい順、古い順、その 2 ページ目と移っておく
  test.beforeEach(async ({ page }) => {
    await page.goto("/articles/new");
    await link(page, "すべての記事").click();
    await count(page, "新しい順に 1〜20");
    await link(page, "古い順").click();
    await count(page, "古い順に 1〜20");
    await link(page, "次へ").scrollIntoViewIfNeeded();
    place = await scrolled(page);
    expect(place).toBeGreaterThan(200);
    await link(page, "次へ").click();
    await count(page, "古い順に 21〜40");
  });

  test("一覧から続けて戻る", async ({ page }) => {
    await cut(page);
    await reload(page);
    await goBackTwice(page);
    await count(page, "新しい順に 1〜20");
    await page.goForward();
    await count(page, "古い順に 1〜20");
  });

  test("書く画面から続けて戻る", async ({ page }) => {
    await link(page, "記事を書く").click();
    await writing(page);
    await reload(page);
    // Next.js は、履歴に残った組み立てが URL と違うと、返事で気づいて頼み直す。それを待つ間に、もう一度戻る
    const deliver = await hold(page, NEXT_SCREEN, 1);
    const first = page.waitForResponse(/&page=2&_rsc=/);
    await page.goBack({ waitUntil: "commit" });
    await (await first).finished();
    await page.goBack({ waitUntil: "commit" });
    deliver();
    await count(page, "古い順に 1〜20");
    await expect(page).toHaveURL("/articles?sort=oldest");
  });

  test("書く画面から戻る途中で、ほかのリンクを押す", async ({ page }) => {
    await link(page, "記事を書く").click();
    await writing(page);
    await reload(page);
    const deliver = await hold(page, /\/articles\?sort=oldest/);
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL("/articles?sort=oldest&page=2");
    await link(page, "TechInsight").click();
    deliver();
    await expect(cards(page)).toHaveCount(9);
    await expect(page).toHaveURL("/");
    await page.goBack();
    await count(page, "古い順に 21〜40");
  });

  test("書く画面へ戻る途中で、一覧のリンクを押す", async ({ page }) => {
    await cut(page);
    await reload(page);
    await page.evaluate(() => window.history.go(-3));
    await expect(page).toHaveURL("/articles/new");
    await link(page, "新しい順").click();
    await count(page, "新しい順に 1〜20");
    await expect(page).toHaveURL("/articles");
  });

  test("画面が動き出す前に戻る", async ({ page }) => {
    /** JavaScript が届く前に戻り、届けて画面を動かし始める */
    async function goBackEarly(steps: number, url: string) {
      const start = await hold(page, "**/_next/static/**/*.js");
      await page.reload({ waitUntil: "commit" });
      await page.evaluate((steps) => window.history.go(steps), steps);
      await expect(page).toHaveURL(url);
      start();
    }
    await cut(page);

    await goBackEarly(-1, "/articles?sort=oldest");
    await count(page, "古い順に 1〜20");
    await expect.poll(() => scrolled(page)).toBe(place);
    await goBackEarly(-2, "/articles/new");
    await writing(page);
    await goBackEarly(1, "/articles");
    await count(page, "新しい順に 1〜20");
  });

  test("再読み込みをしていなければ、書く画面からも、受け取り直さずに戻る", async ({ page }) => {
    // 今と同じ画面へのリンクを押すと、Next.js が履歴を書き直す
    await link(page, "すべての記事").click();
    await count(page, "新しい順に 1〜20");
    const again = page.waitForResponse(NEXT_SCREEN);
    await link(page, "すべての記事").click();
    await (await again).finished();

    await link(page, "記事を書く").click();
    await writing(page);
    await cut(page);
    await page.goBack();
    await count(page, "新しい順に 1〜20");
    await page.goForward();
    await writing(page);
    await goBackTwice(page);
    await count(page, "古い順に 21〜40");
  });
});

test("もう一度試して受け取れたとき、見ている場所を動かさない", async ({ page }) => {
  await page.goto("/articles");
  await page.route("**/api/v1/articles?*", (route) => route.abort());
  await link(page, "古い順").click();
  const retry = page.getByRole("button", { name: "もう一度試す" });
  await expect(retry).toBeVisible();

  await page.unrouteAll();
  await retry.click();
  await expect(page.getByText("1,000 件のうち、古い順に 1〜20 件目")).toBeVisible();

  await expect.poll(() => scrolled(page)).toBe(0);
});

test("幅 320px の画面でも、横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/articles?page=25");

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
  await page.goto("/articles");
  await link(page, "次へ").click();
  await expect(page.getByText("1,000 件のうち、新しい順に 21〜40 件目")).toBeVisible();

  const row = results(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading") })
    .first();
  const [name, category, frame] = await Promise.all(
    [row.getByRole("heading"), row.getByText(/^長いカテゴリ/), results(page)].map((part) =>
      part.boundingBox(),
    ),
  );
  expect(name!.x + name!.width).toBeLessThanOrEqual(category!.x);
  expect(category!.x + category!.width).toBeLessThanOrEqual(frame!.x + frame!.width);

  await page.setViewportSize({ width: 320, height: 640 });
  expect(await width(page)).toBe(320);
});

test.describe("はじめの画面", () => {
  test("新しい記事を、絵と書き出しの付いた 3 列に並べ、選ぶとすぐに読める", async ({ page }) => {
    await page.goto("/");
    await expect(cards(page)).toHaveCount(9);
    const columns = await cards(page).evaluateAll((links) =>
      links.map((link) => link.closest("li")!.getBoundingClientRect().left),
    );
    expect(new Set(columns).size).toBe(3);

    const name = await cards(page).nth(4).textContent();
    await cards(page).nth(4).click();
    await expect(page).toHaveURL(/\/articles\/\d+$/);
    await expect(heading(page)).toHaveText(name!);
    await expect(reader(page)).toBeFocused();

    await page.goBack();
    await expect(cards(page).nth(4)).toHaveText(name!);
  });

  test("スマートフォンで開いても、送る前から記事が見える", async ({ page }) => {
    // 上下の帯を除いた、iPhone 15 のブラウザーの中の大きさ
    await page.setViewportSize({ width: 393, height: 659 });
    await page.goto("/");

    const card = await cards(page).first().locator("xpath=ancestor::li").boundingBox();
    expect(card!.y).toBeLessThan(659 - 80); // 絵の、題名を書いたところまで
  });

  test("一覧に切り替えると、20 件を縦に並べる。開き直しても、記事から戻っても、一覧のまま", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(view(page, "カード")).toHaveAttribute("aria-pressed", "true");
    await view(page, "一覧").click();
    await expect(cards(page)).toHaveCount(20);
    const columns = await cards(page).evaluateAll((links) =>
      links.map((link) => link.closest("li")!.getBoundingClientRect().left),
    );
    expect(new Set(columns).size).toBe(1);

    await page.reload();
    await expect(cards(page)).toHaveCount(20);

    // カードでは出ない、10 件目より後の記事からも、続けられる
    const row = cards(page).nth(14);
    const name = await row.textContent();
    await row.click();
    await expect(heading(page)).toHaveText(name!);
    await page.goBack();
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();

    await page.setViewportSize({ width: 320, height: 640 });
    expect(await width(page)).toBe(320);
    await view(page, "カード").click();
    await expect(cards(page)).toHaveCount(9);
    expect(await width(page)).toBe(320);
  });

  test.describe("JavaScript が動く前", () => {
    test.use({ javaScriptEnabled: false });

    test("一覧を選んであれば、サーバーが最初から一覧で返す", async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "home-view", value: "list", url: baseURL! }]);
      await page.goto("/");
      await expect(cards(page)).toHaveCount(20);
    });
  });

  test("すべての記事へ移ると、一覧の見出しから続けて操作できる", async ({ page }) => {
    await page.goto("/");
    await link(page, "すべての記事を見る").click();

    await expect(page).toHaveURL("/articles");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("すべての記事");
    await expect(page.locator(":focus")).toHaveId("results");
    // 選ぶ前から、始めの記事を横で読める
    await expect(reader(page)).toHaveAccessibleName((await rows(page).first().textContent())!);
  });

  test("絵の色で、4 つのカテゴリを見分けられる", async ({ page }) => {
    await page.goto("/");
    const color = (target: Locator) =>
      target.evaluate((node) => getComputedStyle(node).backgroundColor);
    const colors: string[] = [];
    for (const name of ["AI/ML", "Backend", "DevOps", "Frontend"]) {
      await page.goto(`/articles?${new URLSearchParams({ category: name })}`);
      colors.push(await color(reader(page).locator("[aria-hidden=true][class*=bg-]").first()));
    }
    expect(new Set(colors).size).toBe(4);
  });
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("並べ替えとページの移動ができる", async ({ page }) => {
    await page.goto("/articles");
    await link(page, "古い順").click();
    await link(page, "次へ").click();

    await expect(page).toHaveURL("/articles?sort=oldest&page=2");
    await expect(page.getByText("1,000 件のうち、古い順に 21〜40 件目")).toBeVisible();
  });
});
