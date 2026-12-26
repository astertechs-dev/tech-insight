import { expect, type Page, test } from "@playwright/test";
import { deferred } from "@/test/deferred";
import {
  box,
  cards,
  link,
  method,
  mode,
  near,
  pathTo,
  reader,
  results,
  rows,
  tabTo,
  scrolled,
  untilAlive,
  width,
} from "./support";

const SLOW = "データベースの検索が遅い";
const DEPLOY = "デプロイ中にサービスを止めたくない";
const DINNER = "今日の夕飯のレシピを教えて";

const first = (page: Page) => page.getByRole("heading", { level: 1 });
const HERO = "何を解決したいですか？";

test("文章で質問すると近い順に並び、再読み込みでも「戻る」でも同じ画面になる", async ({ page }) => {
  await page.goto("/");
  const newest = await cards(page).allTextContents();

  await box(page).fill(SLOW);
  await box(page).press("Enter");
  await expect(page).toHaveURL(pathTo({ q: SLOW }));
  await expect(near(page)).toBeVisible();
  await expect(first(page)).toHaveText(SLOW);
  await expect(rows(page).first()).toHaveText(/Database/);
  await expect(page.locator(":focus")).toHaveId("results");
  const nearest = await rows(page).allTextContents();

  await page.reload();
  await expect(rows(page)).toHaveText(nearest);

  await page.goBack();
  await expect(first(page)).toHaveText(HERO);
  await expect(cards(page)).toHaveText(newest);
  await expect(box(page)).toHaveValue("");
});

test("一覧の下のほうからでも続けて尋ねられ、次の答えを始めから見られる", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  await rows(page).last().scrollIntoViewIfNeeded();
  expect(await scrolled(page)).toBeGreaterThan(300);

  await box(page).fill(SLOW); // 下に留まっているので、戻らずに書ける
  await page.getByRole("button", { name: "探す" }).click();

  await expect(first(page)).toHaveText(SLOW);
  await expect(rows(page).first()).toHaveText(/Database/);
  await expect.poll(() => scrolled(page)).toBe(0);
  await expect(page.locator(":focus")).toHaveId("results");
  await expect(box(page)).toHaveValue("");
});

test("答えを受け取れなくても、質問した画面のまま、やり直したり、ほかの質問をしたりできる", async ({
  page,
}) => {
  const answer = deferred<void>();
  let [asked, down] = [0, true];
  await page.route("**/api/v1/search/semantic*", async (route) => {
    asked += 1;
    if (down) return route.abort();
    await answer.promise;
    await route.continue();
  });
  await page.goto("/");
  await link(page, SLOW).click();
  await expect(results(page).getByRole("alert")).toBeVisible();

  const before = asked;
  await box(page).fill(SLOW);
  await box(page).press("Enter"); // 同じ質問をもう一度送る
  await expect.poll(() => asked).toBeGreaterThan(before);
  await expect(results(page).getByRole("alert")).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "もう一度試す" }).click();
  await expect(page.getByRole("button", { name: "試しています…" })).toBeVisible();
  await expect(first(page)).toHaveText(SLOW);

  await box(page).fill(DEPLOY); // 待たずに、ほかの質問をする
  await box(page).press("Enter");
  await expect(results(page).getByRole("status")).toHaveText("記事を読み込んでいます…");
  await expect(first(page)).toHaveText(DEPLOY);

  answer.resolve();
  await expect(near(page)).toBeVisible();
});

test("答えが届くのが遅いと、一覧が見えていない低い画面でも、探していることを伝える", async ({
  page,
}) => {
  const answer = deferred<void>();
  await page.route("**/api/v1/search/semantic?*", async (route) => {
    await answer.promise;
    await route.continue();
  });
  await page.setViewportSize({ width: 640, height: 400 }); // 1280×800 を 2 倍に拡大した広さ
  await page.goto("/");

  await link(page, DEPLOY).click();
  const waiting = page.getByText("探しています…");
  await expect(waiting).toBeInViewport({ ratio: 1 });

  answer.resolve();
  await expect(near(page)).toBeVisible();
  await expect(waiting).toBeHidden();
});

test("合う記事がないかもしれないときは、「やや近い」と呼び、キーワードで探せる", async ({
  page,
}) => {
  await page.goto(pathTo({ q: "デザイナーとの協力の仕方" }));

  const answer = page.getByRole("heading", { name: /^やや近い記事が \d+ 件/ });
  await expect(answer).toBeVisible();
  await rows(page).first().click();
  await expect(reader(page).getByText(/^やや近い記事 1 \/ \d+/)).toBeVisible();

  await link(page, "キーワードで探す").click();
  await expect(method(page, "キーワード")).toHaveAttribute("aria-current", "true");
});

test("近い記事がなければそう伝え、頼まれたときだけ、近い順に見せる", async ({ page }) => {
  await page.goto(pathTo({ q: DINNER }));

  await expect(
    page.getByRole("heading", { name: "この質問に近い記事は、見当たりません" }),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(0);

  const more = page.getByText("それでも、近い順に見る");
  await more.click();
  await expect(rows(page)).toHaveCount(100);
  await more.hover(); // 触れている記事だけに、下線を引く
  const lines = rows(page).locator("span").first();
  await expect(lines).toHaveCSS("text-decoration-line", "none");
  await rows(page).first().hover();
  await expect(lines).toHaveCSS("text-decoration-line", "underline");
  await link(page, "次へ").click();
  await expect(page).toHaveURL(pathTo({ q: DINNER, page: "2" }));
  await expect(page.getByRole("status")).toContainText("近い順に 101〜200 件目");
  await expect(rows(page)).toHaveCount(100);
});

test("質問から離れた記事は、答えと取り違えないように、頼まれるまで畳んでおく", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const count = Number(/\d+/.exec((await near(page).textContent())!)![0]);
  await expect(rows(page)).toHaveCount(count);

  await page.getByText("質問から離れた記事も見る").click();
  await expect(rows(page)).toHaveCount(100);
});

test("近い記事がなければ、質問の例か、キーワードで探し直せる", async ({ page }) => {
  await page.goto(pathTo({ q: DINNER }));
  await link(page, "データベースの検索が遅い").click();
  await expect(page).toHaveURL(pathTo({ q: "データベースの検索が遅い" }));
  await expect(near(page)).toBeVisible();

  await page.goBack();
  const answer = deferred<void>();
  await page.route("**/api/v1/search/keyword?*", async (route) => {
    await answer.promise;
    await route.continue();
  });
  await link(page, "キーワードで探す").click();
  await expect(page).toHaveURL(pathTo({ q: DINNER, mode: "keyword" }));
  // 届くまでは、見えている答えに合わせておく
  await expect(page.getByText("探しています…")).toBeVisible();
  await expect(page.getByRole("list", { name: "質問の例" })).toBeVisible();

  answer.resolve();
  await expect(page.getByRole("heading", { name: "この語を含む記事はありません" })).toBeVisible();
  await expect(page.getByRole("list", { name: "キーワードの例" })).toBeVisible();
  // 押したリンクはなくなるので、答えから続けて操作できるようにする
  await expect(page.getByRole("group", { name: "結果と絞り込み" })).toBeFocused();
});

test("近い記事がなければ、幅の狭い画面でも、例を 4 つとも見せる", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(pathTo({ q: DINNER }));
  await expect(page.getByRole("list", { name: "質問の例" }).getByRole("link")).toHaveCount(4);
});

test("質問を残したまま、絞り込みと解除ができる", async ({ page }) => {
  await page.goto("/");
  await link(page, DEPLOY).click();
  await expect(near(page)).toBeVisible();

  const menu = page.locator("summary", { hasText: "カテゴリ" });
  await menu.click();
  const category = link(page, /^DevOps \d+ 件$/);
  await category.click();
  await expect(page).toHaveURL(pathTo({ q: DEPLOY, category: "DevOps" }));
  await expect(link(page, "DevOps を外す")).toBeVisible();
  await expect(near(page)).toBeVisible();

  await page.goto(pathTo({ q: DEPLOY, category: "Frontend" }));
  await expect(
    page.getByRole("heading", { name: "この絞り込みの中に、近い記事はありません" }),
  ).toBeVisible();
  await link(page, "絞り込みをすべて外す").click();
  await expect(page).toHaveURL(pathTo({ q: DEPLOY }));
  await expect(near(page)).toBeVisible();
});

test("キーボードだけで、質問し、離れた記事の続きまで読める", async ({ page }) => {
  await page.goto("/");

  await tabTo(page, box(page));
  await page.keyboard.type(DEPLOY);
  await page.keyboard.press("Enter");
  await expect(near(page)).toBeVisible();
  await expect(page.locator(":focus")).toHaveId("results");

  await page.getByText("質問から離れた記事も見る").focus();
  await page.keyboard.press("Enter");
  await link(page, "次へ").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(pathTo({ q: DEPLOY, page: "2" }));
  await expect(page.getByRole("status")).toContainText("近い順に 101〜200 件目");
  await expect(page.getByRole("group", { name: "一覧" })).toBeFocused();
  await expect.poll(() => scrolled(page)).toBe(0);
});

test.describe("近さの図", () => {
  test("質問に近いところだけに、色の付いた棒がある", async ({ page }) => {
    await page.goto(pathTo({ q: DEPLOY }));
    const figure = page.getByRole("img", { name: /^質問との近さごとに、記事の数を表した図/ });
    await expect(figure).toHaveAccessibleName(/が近い記事で、DevOps \d+ 件$/);

    const bars = await figure
      .locator("rect")
      .evaluateAll((bars) =>
        bars.map((bar) => [bar.getBoundingClientRect().left, getComputedStyle(bar).fill] as const),
      );
    const colors = bars.map(([, fill]) => fill);
    expect(new Set(colors).size).toBe(2);
    // 色が変わるのは、左から右へ 1 回だけ
    expect(colors.filter((fill, i) => i > 0 && fill !== colors[i - 1])).toHaveLength(1);
  });

  test("言葉で探したときは、図を出さない", async ({ page }) => {
    await page.goto(pathTo({ q: "Redis", mode: "keyword" }));
    await expect(rows(page)).toHaveCount(19);
    await expect(results(page).getByRole("img")).toHaveCount(0);
  });
});

test("幅 320px の画面で文字を 2 倍に拡大しても、横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [
    "/",
    "/articles?year=2024", // 月も日も 2 桁の、いちばん長い日付が並ぶ
    pathTo({ q: DEPLOY.repeat(5) }),
    pathTo({ q: DINNER }),
    pathTo({ q: "PostgreSQL", mode: "keyword" }),
    pathTo({ q: "データベース", mode: "keyword", category: "Backend" }),
  ]) {
    await page.goto(path);
    expect(await width(page)).toBe(320);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    expect(await width(page)).toBe(320);
  }
});

test("低い画面では、欄を下に留めずに、記事を広く見せる", async ({ page }) => {
  for (const [height, stays] of [
    [844, true],
    [500, false],
  ] as const) {
    await page.setViewportSize({ width: 390, height });
    await page.goto("/articles");
    await rows(page).nth(4).scrollIntoViewIfNeeded();
    if (stays) await expect(box(page)).toBeInViewport({ ratio: 1 });
    else await expect(box(page)).not.toBeInViewport();
  }
});

test.describe("JavaScript が届くのが遅いとき", () => {
  /** JavaScript が届く前に画面を操作し、それから JavaScript を動かす。 */
  async function actBeforeScripts(page: Page, path: string, act: () => Promise<void>) {
    const scripts = deferred<void>();
    await page.route("**/*.js", async (route) => {
      await scripts.promise;
      await route.continue();
    });
    await page.goto(path, { waitUntil: "commit" });
    await act();
    scripts.resolve();
  }

  test("書いてあるものは、動き出しても消えない", async ({ page }) => {
    await actBeforeScripts(page, "/", () => box(page).fill(SLOW));

    await untilAlive(box(page));
    await expect(box(page)).toHaveValue(SLOW);
  });

  test("選んだ探し方は、動き出しても残る", async ({ page }) => {
    await actBeforeScripts(page, "/", () => mode(page, "キーワード").check());

    await untilAlive(box(page));
    await expect(mode(page, "キーワード")).toBeChecked();
    await box(page).fill("Redis");
    await box(page).press("Enter");
    await expect(page).toHaveURL(pathTo({ q: "Redis", mode: "keyword" }));
  });

  test("送ってあった一覧は、動き出しても、開いている記事の行に戻さない", async ({ page }) => {
    const last = rows(page).last();
    await actBeforeScripts(page, "/articles/940", () => last.scrollIntoViewIfNeeded());

    await untilAlive(last);
    await page.waitForLoadState("networkidle"); // 戻すとしたら、動き出した直後
    await expect(last).toBeInViewport();
  });
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("絞り込みを残して質問でき、続きも読める", async ({ page }) => {
    await page.goto("/articles?category=DevOps");
    await box(page).fill(DEPLOY);
    await page.getByRole("button", { name: "探す" }).click();

    await expect(page).toHaveURL(pathTo({ q: DEPLOY, mode: "semantic", category: "DevOps" }));
    await expect(near(page)).toBeVisible();
    await page.getByText("質問から離れた記事も見る").click();
    await link(page, "次へ").click();
    await expect(page.getByRole("status")).toContainText("近い順に 101〜");
  });
});
