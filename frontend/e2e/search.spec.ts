import { expect, type Page, test } from "@playwright/test";
import { deferred } from "@/test/deferred";
import {
  box,
  link,
  mode,
  near,
  pathTo,
  reader,
  results,
  rows,
  tabTo,
  titles,
  top,
  untilAlive,
  width,
} from "./support";

const SLOW = "データベースの検索が遅い";
const DEPLOY = "デプロイ中にサービスを止めたくない";
const DINNER = "今日の夕飯のレシピを教えて";

const picture = (page: Page) =>
  page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

test("文章で質問すると近い順に並び、再読み込みでも「戻る」でも同じ画面になる", async ({ page }) => {
  await page.goto("/");
  const newest = await titles(page).allTextContents();

  await box(page).fill(SLOW);
  await box(page).press("Enter");
  await expect(page).toHaveURL(pathTo({ q: SLOW }));
  await expect(near(page)).toBeVisible();
  await expect(titles(page).first()).toHaveText(/Database/);
  const nearest = await titles(page).allTextContents();

  await page.reload();
  await expect(titles(page)).toHaveText(nearest);
  await expect(box(page)).toHaveValue(SLOW);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("何を解決したいですか？");
  await expect(titles(page)).toHaveText(newest);
  await expect(box(page)).toHaveValue("");
});

test("一覧の下のほうから質問しても、答えを上から見られる", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  await titles(page).last().scrollIntoViewIfNeeded();

  await box(page).fill(SLOW); // 上に留まっているので、戻らずに書ける
  await page.getByRole("button", { name: "探す" }).click();

  await expect(titles(page).first()).toHaveText(/Database/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(results(page)).toBeFocused();
});

test("一覧の下のほうから質問を消しても、書く欄が見えている", async ({ page }) => {
  for (const clear of [
    () => link(page, "質問を消して、一覧に戻る").click(),
    async () => {
      await box(page).fill("");
      await box(page).press("Enter");
    },
  ]) {
    await page.goto(pathTo({ q: DEPLOY }));
    await titles(page).last().scrollIntoViewIfNeeded();
    await clear();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("何を解決したいですか？");
    await expect(box(page)).toBeFocused();
    await expect(box(page)).toBeInViewport();
  }
});

test("答えを受け取れなくても、質問した画面のまま、やり直したり、ほかの質問をしたりできる", async ({
  page,
}) => {
  const answer = deferred<void>();
  let asked = 0;
  await page.route("**/api/v1/search/semantic*", async (route) => {
    asked += 1;
    if (asked < 3) return route.abort();
    await answer.promise;
    await route.continue();
  });
  await page.goto("/");
  await link(page, SLOW).click();
  await expect(results(page).getByRole("alert")).toBeVisible();

  await box(page).press("Enter"); // 同じ質問をもう一度送る
  await expect.poll(() => asked).toBe(2);
  await page.getByRole("button", { name: "もう一度試す" }).click();
  await expect(page.getByRole("button", { name: "試しています…" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`「${SLOW}」に近い記事`);

  await box(page).fill(DEPLOY); // 待たずに、ほかの質問をする
  await box(page).press("Enter");
  await expect(results(page).getByRole("status")).toHaveText("記事を読み込んでいます…");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`「${DEPLOY}」に近い記事`);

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

test("スマートフォンの画面でも、いちばん近い記事が、送らずに見える", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(pathTo({ q: DEPLOY }));

  const first = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading") })
    .first();
  await expect(first).toBeInViewport({ ratio: 1 });
  expect(await top(first)).toBeLessThan(560);
  // 近い記事のないカテゴリも、図の粒の色が何を表すのか分かるように、名前を見せる
  const chips = page.getByRole("group", { name: "カテゴリ" });
  for (const name of ["AI/ML", "Backend", "DevOps", "Frontend"]) {
    await expect(chips.getByText(name, { exact: true })).toBeVisible();
  }
});

test("合う記事がないかもしれないときは、「やや近い」と呼び、キーワードで探せる", async ({
  page,
}) => {
  await page.goto(pathTo({ q: "デザイナーとの協力の仕方" }));

  const answer = page.getByRole("heading", { name: /^やや近い記事が \d+ 件あります$/ });
  await expect(answer).toBeVisible();
  await expect(page.getByText("ここから右が、やや近い記事")).toBeVisible();
  await rows(page).first().click();
  await expect(reader(page).getByText(/^やや近い記事 1 \/ \d+/)).toBeVisible();

  await link(page, "キーワードで探す").click();
  await expect(box(page)).toHaveValue("デザイナーとの協力の仕方");
  await expect(mode(page, "キーワード")).toBeChecked();
});

test("近い記事がなければそう伝え、頼まれたときだけ、近い順に見せる", async ({ page }) => {
  await page.goto(pathTo({ q: DINNER }));

  await expect(
    page.getByRole("heading", { name: "この質問に近い記事は、見当たりません" }),
  ).toBeVisible();
  await expect(titles(page)).toHaveCount(0);
  const chips = page.getByRole("group", { name: "カテゴリ" });
  await expect(chips.getByText("Frontend", { exact: true })).toBeVisible(); // 図の粒の色の説明
  await expect(chips.getByRole("link")).toHaveCount(0);

  const more = page.getByText("それでも、近い順に見る");
  await more.click();
  await expect(titles(page)).toHaveCount(20);
  await more.hover(); // 触れている記事だけに、下線を引く
  const lines = rows(page).locator("span").first();
  await expect(lines).toHaveCSS("text-decoration-line", "none");
  await rows(page).first().hover();
  await expect(lines).toHaveCSS("text-decoration-line", "underline");
  await link(page, "次へ").click();
  await expect(page).toHaveURL(pathTo({ q: DINNER, page: "2" }));
  await expect(titles(page)).toHaveCount(20);
});

test("近い記事がなければ、質問の例か、キーワードで探し直せる", async ({ page }) => {
  await page.goto(pathTo({ q: DINNER }));
  await results(page).getByRole("link", { name: "データベースの検索が遅い" }).click();
  await expect(page).toHaveURL(pathTo({ q: "データベースの検索が遅い" }));
  await expect(near(page)).toBeVisible();
  await expect(box(page)).toHaveValue("データベースの検索が遅い");

  await page.goBack();
  await link(page, "キーワードで探す").click();
  await expect(page).toHaveURL(pathTo({ q: DINNER, mode: "keyword" }));
  await expect(page.getByRole("heading", { name: "この語を含む記事はありません" })).toBeVisible();
});

test("質問を残したまま、絞り込みと解除ができる", async ({ page }) => {
  await page.goto("/");
  await link(page, DEPLOY).click();
  await expect(near(page)).toBeVisible();

  const category = link(page, /^DevOps \d+ 件$/);
  await category.click();
  await expect(page).toHaveURL(pathTo({ q: DEPLOY, category: "DevOps" }));
  await expect(category).toHaveAttribute("aria-current", "true");
  await expect(near(page)).toBeVisible();

  await page.goto(pathTo({ q: DEPLOY, category: "Frontend" }));
  await expect(
    page.getByRole("heading", { name: "この絞り込みの中に、近い記事はありません" }),
  ).toBeVisible();
  await link(page, "絞り込みをすべて外す").click();
  await expect(page).toHaveURL(pathTo({ q: DEPLOY }));
  await expect(near(page)).toBeVisible();
});

test("キーボードだけで、質問し、続きを読み、質問を消せる", async ({ page }) => {
  await page.goto("/");

  await tabTo(page, box(page));
  await page.keyboard.type(DEPLOY);
  await page.keyboard.press("Enter");
  await expect(near(page)).toBeVisible();
  await expect(results(page)).toBeFocused();

  await tabTo(page, link(page, "次へ"));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(pathTo({ q: DEPLOY, page: "2" }));
  await expect(page.getByRole("status")).toContainText("近い順に 21〜40 件目");
  const list = page.getByRole("group", { name: "一覧" });
  await expect(list).toBeFocused();
  // 上に留まる入力欄に隠れない
  const [bar, target] = await Promise.all([
    page.getByRole("search").boundingBox(),
    list.boundingBox(),
  ]);
  expect(target!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);

  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Home");
  const clear = link(page, "質問を消して、一覧に戻る");
  await clear.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");
  await expect(box(page)).toBeFocused();
});

test.describe("粒の図", () => {
  /** 質問して、直接開いたときと同じ形に並び終わるまでに、図が見せた形を順に答える。 */
  async function shapesWhileAsking(page: Page): Promise<string[]> {
    await page.goto(pathTo({ q: DEPLOY }));
    const nearness = await picture(page);
    await page.goto("/");
    expect(await picture(page)).not.toBe(nearness);

    const shapes = await page.locator("canvas").evaluateHandle((canvas: HTMLCanvasElement) => {
      const shapes = new Set<string>();
      const look = () => {
        shapes.add(canvas.toDataURL());
        requestAnimationFrame(look);
      };
      look();
      return shapes;
    });
    await link(page, DEPLOY).click();
    await expect.poll(() => picture(page)).toBe(nearness);
    return shapes.evaluate((shapes) => [...shapes]);
  }

  test("質問すると、途中の形を経て並び直し、「戻る」で元の形に戻る", async ({ page }) => {
    const shapes = await shapesWhileAsking(page);
    expect(shapes.length).toBeGreaterThan(2);

    await page.goBack();
    await expect.poll(() => picture(page)).toBe(shapes[0]);
  });

  test("動きを減らす設定なら、途中の形を見せずに並べ直す", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    const shapes = await shapesWhileAsking(page);
    expect(shapes.length).toBe(2);
  });

  test("画面の幅を変えると描き直し、元の幅に戻すと、元と同じ形になる", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(pathTo({ q: DEPLOY }));
    const wide = await picture(page);

    await page.setViewportSize({ width: 390, height: 720 });
    await expect.poll(() => picture(page)).not.toBe(wide);
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(() => picture(page)).toBe(wide);
  });

  test("画面を拡大すると、図の幅は同じでも、にじまないように描き直す", async ({ page }) => {
    const devtools = await page.context().newCDPSession(page);
    /** ブラウザーの拡大と同じように、画面を狭く、細かくする。 */
    const zoom = (scale: number) =>
      devtools.send("Emulation.setDeviceMetricsOverride", {
        width: 1920 / scale,
        height: 1080 / scale,
        deviceScaleFactor: scale,
        mobile: false,
      });
    const canvas = page.locator("canvas");
    const size = () =>
      canvas.evaluate(({ width, clientWidth }: HTMLCanvasElement) => [width, clientWidth]);
    await zoom(1);
    await page.goto(pathTo({ q: DEPLOY }));
    const [width] = await size();

    for (const scale of [1.25, 1]) {
      await zoom(scale);
      await expect.poll(size).toEqual([Math.round(width! * scale), width]);
    }
  });

  test("配色を変えると、粒の色も変わる", async ({ page }) => {
    await page.goto("/");
    const before = await picture(page);

    await page.getByRole("button", { name: "明るい配色と暗い配色を切り替える" }).click();
    await expect.poll(() => picture(page)).not.toBe(before);
  });
});

test("幅 320px の画面で文字を 2 倍に拡大しても、横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [
    "/",
    pathTo({ q: DEPLOY.repeat(5) }),
    pathTo({ q: DINNER }),
    pathTo({ q: "PostgreSQL", mode: "keyword" }),
    pathTo({ q: "データベース", mode: "keyword", category: "Backend" }),
  ]) {
    await page.goto(path);
    expect(await width(page)).toBe(320);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    expect(await width(page)).toBe(320);
    // 図の枠は、はみ出したものを隠すので、ページの幅を見ても分からない
    const cut = page
      .locator("figcaption")
      .evaluateAll(
        (captions) =>
          captions.filter((caption) => caption.scrollWidth > caption.clientWidth).length,
      );
    expect(await cut).toBe(0);
  }
});

test("狭い画面では、欄を上に留めずに、記事を広く見せる", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(pathTo({ q: DEPLOY }));

  await titles(page).last().scrollIntoViewIfNeeded();

  await expect(box(page)).not.toBeInViewport();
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

  test("選んだ探し方で、動き出してから探し直す", async ({ page }) => {
    await actBeforeScripts(page, pathTo({ q: "Redis" }), () => mode(page, "キーワード").check());

    await expect(page).toHaveURL(pathTo({ q: "Redis", mode: "keyword" }));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("「Redis」を含む記事");
  });
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("絞り込みを残して質問でき、続きも読める", async ({ page }) => {
    await page.goto(pathTo({ category: "DevOps" }));
    await box(page).fill(DEPLOY);
    await page.getByRole("button", { name: "探す" }).click();

    await expect(page).toHaveURL(pathTo({ q: DEPLOY, mode: "semantic", category: "DevOps" }));
    await expect(near(page)).toBeVisible();
    await link(page, "次へ").click();
    await expect(page.getByRole("status")).toContainText("近い順に 21〜40 件目");
  });
});
