import { expect, type Page } from "@playwright/test";
import {
  box,
  cards,
  current,
  heading,
  link,
  overview,
  pathTo,
  reader,
  rows,
  tabTo,
  test,
} from "./support";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("Ctrl キーと K で、一覧の途中からでも検索欄へ移り、続けて質問できる", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 }); // 欄を下に留めない、低い画面
  await page.goto("/articles");
  await rows(page).first().scrollIntoViewIfNeeded();
  await expect(box(page)).not.toBeInViewport();
  await page.keyboard.press("Control+k");

  await expect(box(page)).toBeFocused();
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  await page.keyboard.type("PostgreSQL");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(pathTo({ q: "PostgreSQL" }));

  // 送ると空になるので、消さなくても続けて尋ねられる
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Kubernetes");
  await expect(box(page)).toHaveValue("Kubernetes");
});

test("はじめの画面で、質問の欄を飛ばして、新しい記事へ移れる", async ({ page }) => {
  await page.goto("/");
  const skip = link(page, "質問の欄を飛ばして、新しい記事へ移る");
  await tabTo(page, skip);
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");

  await expect(page.getByRole("list", { name: "新しい記事" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "新しい記事" })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(cards(page).first()).toBeFocused();
  await expect(page).toHaveURL("/"); // 「戻る」を押す回数は増えない
});

test("絞り込みの選択肢を、上下の矢印キーで選べる。記事は動かない", async ({ page }) => {
  await page.goto("/articles");
  await tabTo(page, overview(page).getByText("カテゴリ", { exact: true }));

  await page.keyboard.press("ArrowDown");
  await expect(overview(page).getByRole("link", { name: /^AI\/ML/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight"); // 記事を移る近道のキー
  await expect(overview(page).getByRole("link", { name: /^Backend/ })).toBeFocused();
  await expect(page).toHaveURL("/articles");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/articles?category=Backend");
});

test("一覧の行の上で、上下の矢印キーを押すと、横の記事が切り替わる", async ({ page }) => {
  await page.goto("/articles");
  const names = await rows(page).allTextContents();
  await rows(page).first().focus();

  for (const at of [1, 2]) {
    await page.keyboard.press("ArrowDown");
    await expect(heading(page)).toHaveText(names[at]!);
    await expect(rows(page).nth(at)).toBeFocused(); // 続けて移れる
    await expect(current(page)).toContainText(names[at]!.split(": ")[1]!);
  }
  await page.keyboard.press("ArrowUp");
  await expect(heading(page)).toHaveText(names[1]!);
  await expect(rows(page).nth(1)).toBeFocused();
});

test("記事を読みながら、左右の矢印キーで前後の記事へ移り、Esc キーで一覧に戻る", async ({
  page,
}) => {
  await page.goto("/articles");
  const [first, second] = await rows(page).allTextContents();
  await rows(page).first().press("Enter");
  await expect(heading(page)).toHaveText(first!);

  await page.keyboard.press("ArrowRight");
  await expect(heading(page)).toHaveText(second!);
  await page.keyboard.press("ArrowRight");
  await expect(heading(page)).not.toHaveText(second!);
  await page.keyboard.press("ArrowLeft");
  await expect(heading(page)).toHaveText(second!);
  await expect(reader(page)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(rows(page).nth(1)).toBeFocused();
  await expect(heading(page)).toHaveText(second!); // 記事は、横に開いたままにする
});

test("矢印キーと Esc キーは、もともとの働きがあるところでは、記事を動かさない", async ({
  page,
  post,
}) => {
  const path = await post("横に長いコード", `\`\`\`\n${"a".repeat(400)}\n\`\`\``);
  await page.goto("/articles?sort=oldest");
  await link(page, "横に長いコード").click();
  await expect(heading(page)).toHaveText("横に長いコード");

  const code = reader(page).getByRole("group", { name: "コード" });
  await code.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => code.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);

  await box(page).fill("書きかけ");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(`${path}?sort=oldest`);
});

test("開いているものは、Esc キーで 1 つずつ閉じる", async ({ page }) => {
  await page.goto(pathTo({ q: "デプロイ中にサービスを止めたくない" }));
  await rows(page).first().click();
  await expect(reader(page)).toBeVisible();
  const path = () => page.evaluate(() => window.location.pathname);

  // 削除を確かめる枠
  await button(page, "この記事を削除").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await path()).toMatch(/^\/articles\//);

  // 絞り込みのメニュー
  await overview(page).getByText("著者", { exact: true }).click();
  const menu = overview(page).getByRole("link", { name: /^Tanaka/ });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  expect(await path()).toMatch(/^\/articles\//);

  // メニューを開くボタンに現在地があっても、もう閉じていれば、一覧の行に戻る
  await expect(overview(page).getByText("著者", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(rows(page).first()).toBeFocused();
});

test("書き終えたら、Ctrl キーと Enter で公開でき、公開した記事から続けて操作できる", async ({
  page,
  discard,
}) => {
  await page.goto("/articles/new");
  await page.getByRole("combobox", { name: "著者" }).fill("Tanaka");
  await page.getByRole("radio", { name: "DevOps" }).check();
  await page.getByRole("textbox", { name: "本文" }).fill("本文");
  await page.getByRole("textbox", { name: "題名" }).fill("キーボードで公開した記事");
  await page.keyboard.press("Enter"); // ここでは、まだ公開しない
  await expect(button(page, "公開する")).toBeVisible();
  await page.keyboard.press("Control+Enter");

  await expect(heading(page)).toHaveText("キーボードで公開した記事");
  discard(new URL(page.url()).pathname);
  await expect(reader(page)).toBeFocused();
  await tabTo(page, link(page, "編集"));
  await page.keyboard.press("Enter");

  // 編集した後も、同じ
  await page.getByRole("textbox", { name: "本文" }).fill("直した本文");
  await page.keyboard.press("Control+Enter");
  await expect(reader(page)).toContainText("直した本文");
  await expect(reader(page)).toBeFocused();
});

test("書いている途中で公開しようとして、できなくても、そのまま続きを書ける", async ({ page }) => {
  await page.route("**/api/v1/articles", (route) => route.abort());
  await page.goto("/articles/new");
  const body = page.getByRole("textbox", { name: "本文" });
  await body.fill("前後");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Control+Enter");

  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(body).toBeFocused();
  await page.keyboard.type("と");
  await expect(body).toHaveValue("前と後");
});

test("どこから公開しようとしても、できなかったわけが見える", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.route("**/api/v1/articles", (route) => route.abort());
  await page.goto("/articles/new");
  await page.getByRole("textbox", { name: "題名" }).fill("題名");
  await expect(button(page, "公開する")).not.toBeInViewport();
  await page.keyboard.press("Control+Enter");

  await expect(page.getByRole("main").getByRole("alert")).toBeInViewport({ ratio: 0.99 });
});
