import { expect, type Page } from "@playwright/test";
import { expectAccessible } from "./accessibility";
import {
  box,
  heading,
  link,
  mode,
  near,
  pathTo,
  reader,
  results,
  rows,
  tabTo,
  test,
  top,
  untilAlive,
  width,
} from "./support";

const DEPLOY = "デプロイ中にサービスを止めたくない";

/** 一覧の、開いている記事の行 */
const current = (page: Page) =>
  page.getByRole("listitem").filter({ has: page.locator('a[aria-current="page"][id]') });

test("一覧の横で記事を開き、前後の記事を読み比べて、元の場所に戻れる", async ({ page }) => {
  await page.goto("/");
  const row = rows(page).nth(11);
  await row.scrollIntoViewIfNeeded();
  const [name, height] = [await row.textContent(), await top(row)];
  const scrolled = await page.evaluate(() => window.scrollY);

  await row.click();
  await expect(page).toHaveURL(/\/articles\/\d+$/);
  await expect(heading(page)).toHaveText(name!);
  await expect(page).toHaveTitle(`${name} | TechInsight`);
  await expect(reader(page)).toBeFocused();
  await expect(reader(page).getByText("12 / 1,000")).toBeVisible();
  // 読み比べやすいように、選んだ行は、押した場所から動かさない
  await expect(current(page)).toContainText(name!.split(": ")[0]!);
  expect(Math.abs((await top(row)) - height)).toBeLessThan(2);
  expect(await top(reader(page))).toBeGreaterThanOrEqual(0);

  await link(page, "次の記事").click();
  await expect(reader(page).getByText("13 / 1,000")).toBeVisible();
  await expect(heading(page)).toHaveText((await rows(page).nth(12).textContent())!);
  await expect(link(page, "次の記事")).toBeFocused(); // 続けて移れる
  await expect(current(page)).toBeInViewport({ ratio: 1 });
  await link(page, "前の記事").click();
  await expect(heading(page)).toHaveText(name!);

  await link(page, "記事を閉じる").click();
  await expect(page).toHaveURL("/");
  await expect(row).toBeFocused();
  expect(Math.abs((await top(row)) - height)).toBeLessThan(2);

  await page.goBack();
  await expect(heading(page)).toHaveText(name!);
  for (let i = 0; i < 3; i++) await page.goBack();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("ページの端の記事からも、続けて前後へ移れる", async ({ page }) => {
  await page.goto("/");
  const last = await rows(page).last().textContent();
  await rows(page).last().click();
  await expect(reader(page).getByText("20 / 1,000")).toBeVisible();

  await link(page, "次の記事").click();
  await expect(page).toHaveURL(/\/articles\/\d+\?page=2$/);
  await expect(page.getByText("1,000 件のうち、新しい順に 21〜40 件目")).toBeVisible();
  await expect(reader(page).getByText("21 / 1,000")).toBeVisible();
  await expect(heading(page)).toHaveText((await rows(page).first().textContent())!);
  await expect(current(page)).toBeInViewport({ ratio: 1 });

  await link(page, "前の記事").click();
  await expect(page).toHaveURL(/\/articles\/\d+$/);
  await expect(heading(page)).toHaveText(last!);
  await expect(current(page)).toBeInViewport({ ratio: 1 });
});

test("質問の結果から開くと、図を畳み、近い記事の何件目かを伝える", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const count = Number(/\d+/.exec((await near(page).textContent())!)![0]);
  const first = rows(page).first();
  const height = await top(first);
  await first.click();
  await expect(reader(page).getByText(`近い記事 1 / ${count}`)).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);

  await link(page, "記事を閉じる").click();
  await expect(first).toBeFocused();
  await expect(page.locator("canvas")).toBeInViewport();
  expect(Math.abs((await top(first)) - height)).toBeLessThan(2);

  // 近い記事の最後から、もう 1 件先へ移る
  await page.goto(pathTo({ q: DEPLOY, page: String(Math.ceil(count / 20)) }));
  await rows(page)
    .nth((count - 1) % 20)
    .click();
  await expect(reader(page).getByText(`近い記事 ${count} / ${count}`)).toBeVisible();
  await link(page, "次の記事").click();
  await expect(reader(page).getByText(`離れた記事 ${count + 1} / 449`)).toBeVisible();
});

test("幅 320px の画面で文字を 2 倍に拡大しても、一覧の何件目かが、帯の中で欠けない", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/articles/25?${new URLSearchParams({ q: DEPLOY, page: "2" })}`);
  await page.addStyleTag({ content: "html { font-size: 200% }" });

  const spot = reader(page).getByText(/^離れた記事/);
  await expect(spot).toBeVisible();
  expect(await spot.evaluate((text) => text.scrollWidth <= text.clientWidth)).toBe(true);
  expect(await width(page)).toBe(320);
});

test("記事の URL を直接開いても読める。リンクをコピーすると、一覧の条件は入らない", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/articles/940?category=Backend&sort=oldest");
  await expect(heading(page)).toHaveText(/^Designing GraphQL/);
  await expect(reader(page).getByText("In this article")).toBeVisible();
  await expect(page.getByRole("heading", { name: "古い記事" })).toBeVisible();

  await page.getByRole("button", { name: "リンクをコピー" }).click();
  await expect(page.getByText("リンクをコピーしました")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    new URL("/articles/940", page.url()).href,
  );
});

for (const id of ["999999999", "0", "abc"]) {
  test(`記事のない URL（/articles/${id}）を開くと、404 で伝える`, async ({ page }) => {
    const response = await page.goto(`/articles/${id}`);

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "このページはありません" })).toBeVisible();
    await link(page, "記事を探す").click();
    await expect(box(page)).toBeVisible();
  });
}

test("記事を読みながら探しても、記事は開いたまま残る", async ({ page }) => {
  await page.goto("/articles/940");
  await box(page).fill("PostgreSQL");
  await mode(page, "キーワード").check();

  await expect(page).toHaveURL("/articles/940?q=PostgreSQL&mode=keyword");
  await expect(
    page.getByRole("heading", { name: "この語を含む記事が 21 件あります" }),
  ).toBeVisible();
  await expect(heading(page)).toHaveText(/^Designing GraphQL/);
});

test("記事を閉じると、その行は、上に留まる入力欄に隠れずに見える", async ({ page }) => {
  await page.goto(pathTo({ q: "Kubernetes", mode: "keyword" }));
  await rows(page).nth(5).click();
  await expect(current(page)).toBeVisible();
  await page.reload(); // 開く前の高さが、分からないようにする
  await expect(current(page)).toBeVisible();
  // 開いている行を、画面の上の端の近くまで送る
  await current(page).evaluate((row: HTMLElement) => {
    window.scrollTo(0, document.body.scrollHeight);
    row.style.scrollMarginTop = "20px";
    row.scrollIntoView();
  });

  await link(page, "記事を閉じる").click();
  await expect(rows(page).nth(5)).toBeFocused();
  const form = await page.getByRole("search").boundingBox();
  expect(await top(rows(page).nth(5))).toBeGreaterThan(form!.y + form!.height);
});

test("畳んである一覧の中の記事を開いているときは、広げて見せる", async ({ page }) => {
  const fold = page.getByText("それでも、近い順に見る");
  await page.goto(pathTo({ q: "今日の夕飯のレシピを教えて" }));
  await fold.click();
  await rows(page).nth(1).click();
  await expect(reader(page).getByText("2 / 449")).toBeVisible();

  await page.goBack();
  await fold.click();
  await expect(rows(page).nth(1)).toBeHidden();
  await page.goForward();
  await expect(current(page)).toBeInViewport({ ratio: 1 });

  await page.reload();
  await expect(current(page)).toBeInViewport({ ratio: 1 });
});

test("一覧を畳んでから記事を閉じても、現在地を見失わない", async ({ page }) => {
  await page.goto(pathTo({ q: "今日の夕飯のレシピを教えて" }));
  await page.getByText("それでも、近い順に見る").click();
  await rows(page).nth(1).click();
  await page.getByText("それでも、近い順に見る").click();

  await link(page, "記事を閉じる").click();
  await expect(results(page)).toBeFocused();
});

test("キーボードだけで、一覧を飛ばして記事へ移り、次の記事を開ける", async ({ page }) => {
  await page.goto("/articles/940");

  const skip = link(page, "一覧を飛ばして、記事へ移る");
  await tabTo(page, skip);
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(reader(page)).toBeFocused();
  await tabTo(page, link(page, "次の記事"));
  await page.keyboard.press("Enter");

  await expect(reader(page).getByText("2 / 1,000")).toBeVisible();
});

test("横に並べられない画面では、記事を閉じるまで一覧を隠す", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const row = rows(page).nth(11);
  await row.scrollIntoViewIfNeeded();
  const [name, height] = [await row.textContent(), await top(row)];
  await row.click();

  await expect(heading(page)).toHaveText(name!);
  await expect(results(page)).toBeHidden();
  await link(page, "記事を閉じる").click();
  await expect(row).toBeFocused();
  expect(Math.abs((await top(row)) - height)).toBeLessThan(2);

  await row.click();
  await link(page, "次の記事").click();
  await expect(reader(page).getByText("13 / 1,000")).toBeVisible();

  await link(page, "記事を閉じる").click();
  await expect(rows(page).nth(12)).toBeFocused();
  await expect(rows(page).nth(12)).toBeInViewport();
});

test("狭い画面で開いてから幅を広げると、現れた一覧で、開いている行が見える", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  await rows(page).nth(15).click();
  await expect(results(page)).toBeHidden();

  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(current(page)).toBeInViewport({ ratio: 1 });

  // 一覧のほかのところを見ている間は、幅が変わっても動かさない
  await rows(page).first().scrollIntoViewIfNeeded();
  await page.setViewportSize({ width: 1380, height: 820 });
  await expect(rows(page).first()).toBeInViewport({ ratio: 1 });
});

test("本文を表示する部品を読み込めなくても、書かれたままの文章を読める", async ({ page }) => {
  await page.goto("/");
  let blocked = 0;
  await page.route("**/_next/static/chunks/**", (route) => {
    blocked += 1;
    return route.abort();
  });
  await rows(page).first().click();

  await expect(reader(page).getByText("In this article")).toBeVisible();
  expect(blocked).toBeGreaterThan(0);
});

test("サーバーが返した本文は、画面が動き出しても消えない", async ({ page }) => {
  const text = reader(page).getByText("In this article");
  await page.goto("/articles/940", { waitUntil: "commit" });
  const first = (await text.elementHandle())!; // 描き直すと、別の要素に置き換わる

  await untilAlive(text);
  expect(await first.evaluate((node) => node.isConnected)).toBe(true);
});

test.describe("Markdown で書いた記事", () => {
  const content = `
新しい版を**先に**起動する。詳しくは[設定の例](#設定の例)と脚注[^1]にある。

# 切り替えの流れ

## 設定の例

\`\`\`yaml:deploy/web.yaml
replicas: 3 # 台数
\`\`\`

| 方式 | 切り替えにかかる時間 | 向いているところ |
| ---- | -------------------: | ---------------- |
| ローリング | 5 分 | 台数が多いところ |

- [x] \`/readyz\` を用意する

[^1]: 出典の本の 3 章
`;
  let path: string;

  test.beforeEach(async ({ post }) => {
    path = await post("止めずにリリースする: ローリング更新の手順", content);
  });

  test("見出し、コード、表、脚注を読みやすく見せ、コードをコピーできる", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(path);
    const text = reader(page);

    // 題名が h1 なので、本文の見出しは h2 から始める
    await expect(text.getByRole("heading", { name: "切り替えの流れ", level: 2 })).toBeVisible();
    await expect(text.getByRole("heading", { name: "設定の例", level: 3 })).toBeVisible();
    await expect(text.getByRole("columnheader")).toHaveCount(3);
    await expect(text.getByRole("img", { name: "済み" })).toBeVisible();

    await expect(text.getByText("deploy/web.yaml")).toBeVisible();
    const color = (part: string) =>
      text.getByText(part, { exact: true }).evaluate((code) => getComputedStyle(code).color);
    await expect
      .poll(async () => new Set([await color("replicas:"), await color("3")]).size)
      .toBe(2);
    await text.getByRole("button", { name: "コードをコピー" }).click();
    await expect(text.getByText("コードをコピーしました")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("replicas: 3 # 台数");
  });

  test("本文の見出しや脚注へ移っても、「戻る」で一覧に戻れる", async ({ page }) => {
    await page.goto("/?category=DevOps&year=2020");
    await rows(page).click();
    await reader(page).getByRole("link", { name: "設定の例" }).click();
    await expect(reader(page).getByRole("heading", { name: "設定の例" })).toBeFocused();
    await reader(page).getByRole("link", { name: "[1]" }).click();

    const note = reader(page).getByRole("listitem").filter({ hasText: "出典の本の 3 章" });
    await expect(note).toBeFocused();
    await expect(note).toBeInViewport();
    await expect(page).toHaveURL(`${path}?category=DevOps&year=2020`);

    await page.goBack();
    await expect(page).toHaveURL("/?category=DevOps&year=2020");
    await expect(reader(page)).toBeHidden();
  });

  test("長い記事の途中から短い記事へ移っても、続けて押せるように、ボタンの場所を変えない", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${path}?category=DevOps&sort=oldest`);
    await reader(page).getByText("出典の本の 3 章").scrollIntoViewIfNeeded();
    const next = link(page, "次の記事");
    const height = await top(next);

    await next.click();
    await expect(reader(page).getByText("In this article")).toBeVisible();
    expect(await top(next)).toBe(height);
    await expect(heading(page)).toBeInViewport();
  });

  test("幅 320px の画面で文字を 2 倍に拡大しても、広い表だけを横に送って読める", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    const table = reader(page).getByRole("group", { name: "表" });
    await expect(table).toBeVisible();

    expect(await width(page)).toBe(320);
    expect(await table.evaluate((frame) => frame.scrollWidth > frame.clientWidth)).toBe(true);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    expect(await width(page)).toBe(320);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`機械で見つけられる使いにくさがない（${colorScheme}）`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(reader(page).getByText("deploy/web.yaml")).toBeVisible();

      await expectAccessible(page);
    });
  }
});

test("時間のかかる本文は、ほかの人を待たせないように、サーバーではなくブラウザーで組み立てる", async ({
  page,
  request,
  post,
}) => {
  const html = async (path: string) => (await request.get(path)).text();
  const ordinary = await post("ふつうの記事", "- **要点**は 1 つ。");
  expect(await html(ordinary)).toContain("<strong>要点</strong>");

  for (const content of [
    `- **要点**は 1 つ。${"説明が続く。".repeat(2_000)}`,
    `前書き\n${"- ".repeat(101)}**要点**は 1 つ。`,
  ]) {
    const heavy = await post("時間のかかる記事", content);
    expect(await html(heavy)).not.toContain("<strong>要点</strong>");
    await page.goto(heavy);
    await expect(reader(page).getByText("要点", { exact: true })).toBeVisible();
  }
});

test("組み立てに失敗する本文でも、書かれたままの文章と、横の一覧を見せる", async ({
  page,
  post,
}) => {
  const path = await post("深すぎる引用", `${">".repeat(9_000)} 引用の中身`);
  const failed = page.waitForEvent("console", (message) => message.text().includes("call stack"));

  await page.goto(path);
  await failed;
  await expect(reader(page).getByText("引用の中身")).toBeVisible();
  await expect(rows(page)).toHaveCount(20);
});

test.describe("JavaScript が動く前", () => {
  test.use({ javaScriptEnabled: false });

  test("記事を開いて、前後へ移り、一覧に戻れる", async ({ page }) => {
    await page.goto("/?sort=oldest");
    const names = await rows(page).allTextContents();
    await rows(page).nth(4).click();
    await expect(heading(page)).toHaveText(names[4]!);
    await expect(reader(page).getByText("In this article")).toBeVisible();

    await link(page, "次の記事").click();
    await expect(heading(page)).toHaveText(names[5]!);
    await link(page, "記事を閉じる").click();
    await expect(page).toHaveURL("/?sort=oldest");
  });

  test("長い記事も読める", async ({ page, post }) => {
    await page.goto(await post("長い記事", "止めずにリリースする手順。\n\n".repeat(200)));
    await expect(reader(page).getByText("止めずにリリースする手順。").last()).toBeVisible();
  });

  test("畳んである一覧の、続きのページやその中の記事を開くと、はじめから広げてある", async ({
    page,
  }) => {
    await page.goto(pathTo({ q: "今日の夕飯のレシピを教えて", page: "2" }));
    await rows(page).first().click();
    await expect(current(page)).toBeVisible();
  });
});
