import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { expectAccessible } from "./accessibility";
import { heading, link, reader, rows, tabTo, test, top, width } from "./support";

const CONTENT = "新しい版を先に起動する。\n\n30 秒だけ待つ。\n\n古い版を止める。";

const title = (page: Page) => page.getByRole("textbox", { name: "タイトル" });
const body = (page: Page) => page.getByRole("textbox", { name: "本文" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const notice = (page: Page) => page.getByRole("region", { name: "お知らせ" });
/** ほかの人が先に保存した内容と、違うところを見せる枠 */
const panel = (page: Page) => page.getByRole("region", { name: /違うところがあります/ });
/** どうするかを、すべて選び終えたことを伝える枠 */
const settled = (page: Page) =>
  page.getByRole("region", { name: "違うところは、すべて決まりました" });

/** ほかの人が、先に保存する。 */
async function saveByOther(
  request: APIRequestContext,
  path: string,
  changes: { title?: string; content?: string; author?: string },
) {
  const saved = await (await request.get(`/api/v1${path}`)).json();
  const { title, content, author, category, published_at, version } = saved;
  const data = { title, content, author, category, published_at, version, ...changes };
  expect((await request.put(`/api/v1${path}`, { data })).status()).toBe(200);
}

/** ほかの人が、先に消す。 */
async function removeByOther(request: APIRequestContext, path: string) {
  const { version } = await (await request.get(`/api/v1${path}`)).json();
  expect((await request.delete(`/api/v1${path}?version=${version}`)).status()).toBe(204);
}

test("読んでいる記事を直して保存すると、同じ一覧の横に、直した記事が開く", async ({
  page,
  post,
}) => {
  const path = await post("止めずにリリースする", CONTENT);
  await page.goto("/articles?sort=oldest");
  await link(page, "止めずにリリースする").click();
  await link(page, "編集").click();
  await expect(page).toHaveURL(`${path}/edit?sort=oldest`);
  await expect(page).toHaveTitle("「止めずにリリースする」を編集 | TechInsight");
  await expect(link(page, "記事を書く")).toHaveCount(0); // ほかの記事を書き始めるリンクは、出さない
  await expect(title(page)).toHaveValue("止めずにリリースする");
  await expect(body(page)).toHaveValue(CONTENT);
  await expect(page.getByRole("combobox", { name: "著者" })).toHaveValue("Tanaka");
  await expect(page.getByRole("radio", { name: "DevOps" })).toBeChecked();
  await expect(page.getByLabel("公開日時")).toHaveValue("2020-01-01T09:00");

  await title(page).fill("止めずにリリースする: 改訂版");
  await body(page).fill(CONTENT.replace("30 秒", "**60 秒**"));
  await button(page, "保存する").click();

  await expect(page).toHaveURL(`${path}?sort=oldest`);
  await expect(heading(page)).toHaveText("止めずにリリースする: 改訂版");
  await expect(reader(page).locator("strong")).toHaveText("60 秒");
  await expect(reader(page).getByText("に更新")).toBeVisible();
  await expect(rows(page).first()).toHaveText("止めずにリリースする: 改訂版");

  // 読み終える前に消えないように、閉じるか、ほかの記事へ移るまで残す
  await expect(notice(page)).toHaveText("保存しました");
  await page.getByRole("button", { name: "お知らせを閉じる" }).click();
  await expect(notice(page)).toHaveText("");
});

test("変更は、再読み込みしても残る。取り消しても、元に戻せる", async ({ page, post }) => {
  const path = await post("題名", CONTENT);
  await page.goto(`${path}/edit`);
  await title(page).fill("新しい題名");
  await page.reload();
  await expect(title(page)).toHaveValue("新しい題名");
  await expect(body(page)).toHaveValue(CONTENT);

  await button(page, "変更を取り消す").press("Enter");
  await expect(title(page)).toHaveValue("題名");
  await expect(button(page, "取り消した変更を元に戻す")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveValue("新しい題名");

  // 書きかけは、記事ごとに残す
  const other = await post("ほかの記事", CONTENT);
  await page.goto(`${other}/edit`);
  await expect(title(page)).toHaveValue("ほかの記事");
  await page.goto("/articles/new");
  await expect(title(page)).toHaveValue("");
});

test("2 つのタブで編集して、片方で保存すると、もう片方にも、保存した内容が見える", async ({
  page,
  context,
  post,
}) => {
  const path = await post("題名", CONTENT);
  const other = await context.newPage();
  for (const tab of [page, other]) await tab.goto(`${path}/edit`);
  await title(page).fill("新しい題名");
  await expect(title(other)).toHaveValue("新しい題名");

  await button(page, "保存する").click();
  await expect(heading(page)).toHaveText("新しい題名");

  await expect(other.getByText(/^書きかけは、このブラウザーに自動で残ります/)).toBeVisible();
  await expect(title(other)).toHaveValue("新しい題名");
});

test("ほかの人が、違うところを先に直していたら、どちらの変更も残して保存する", async ({
  page,
  request,
  post,
}) => {
  const path = await post("題名", CONTENT);
  await page.goto(`${path}/edit`);
  await body(page).fill(CONTENT.replace("30 秒", "60 秒"));
  await saveByOther(request, path, {
    title: "ほかの人の題名",
    content: CONTENT.replace("古い版", "前の版"),
  });
  await button(page, "保存する").click();

  await expect(heading(page)).toHaveText("ほかの人の題名");
  await expect(reader(page)).toContainText("60 秒だけ待つ。 前の版を止める。");
  await expect(notice(page)).toContainText("ほかの人が先に保存した変更も、残しています");
});

test("ほかの人が、同じところを先に直していたら、両方の内容を見て、どうするかを選べる", async ({
  page,
  request,
  post,
}) => {
  const path = await post("題名", CONTENT);
  await page.goto(`${path}/edit`);
  await title(page).fill("自分の題名");
  await body(page).fill(CONTENT.replace("30 秒", "60 秒"));
  await saveByOther(request, path, {
    title: "ほかの人の題名",
    content: CONTENT.replace("30 秒だけ", "ログが出てから"),
  });
  await button(page, "保存する").press("Enter");

  // まだ保存せずに、違うところを目立たせて見せる。保存のボタンが下にあっても、枠の始めから見える
  await expect(panel(page)).toBeFocused();
  await expect(panel(page).getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
  await expect(panel(page).getByRole("heading", { level: 3 })).toHaveText([
    "タイトル",
    "本文の 3 行目",
  ]);
  const theirs = panel(page).getByRole("group", { name: "今の記事" });
  const mine = panel(page).getByRole("group", { name: "あなたの変更" });
  await expect(theirs).toHaveText(["ほかの人の題名", "ログが出てから待つ。"]);
  await expect(mine).toHaveText(["自分の題名", "60 秒だけ待つ。"]);
  await expect(theirs.nth(1).locator("mark")).toHaveText(["ログが出てから"]);
  await expect(mine.nth(1).locator("mark")).toHaveText(["60 秒だけ"]);
  expect((await (await request.get(`/api/v1${path}`)).json()).version).toBe(2);

  // キーボードだけで選べる。選んだものは欄に入り、次のところへ移る
  await tabTo(page, panel(page).getByRole("button", { name: "今の記事に合わせる" }).nth(1));
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveValue("ほかの人の題名");
  await expect(panel(page).getByRole("heading", { name: "本文の 3 行目" })).toBeFocused();
  await tabTo(page, button(page, "両方を残す"));
  await page.keyboard.press("Enter");
  await expect(panel(page)).toHaveCount(0);
  await expect(body(page)).toHaveValue(
    CONTENT.replace("30 秒だけ待つ。", "ログが出てから待つ。\n60 秒だけ待つ。"),
  );

  // 選び終えたところで、そのまま保存できる
  await expect(settled(page)).toBeFocused();
  await expect(settled(page)).toBeInViewport({ ratio: 1 });
  await expectAccessible(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("ほかの人の題名");
  await expect(reader(page)).toContainText("ログが出てから待つ。 60 秒だけ待つ。");
});

test("両方の内容を見せた後に、書き戻しても、ダブルクリックしても、欄の内容は思わぬものに変わらない", async ({
  page,
  request,
  post,
}) => {
  const path = await post("切り替え", CONTENT);
  await page.goto(`${path}/edit`);
  await title(page).fill("切り替えの手順");
  await body(page).fill(CONTENT.replace("30 秒", "60 秒"));
  await saveByOther(request, path, {
    title: "安全な切り替え",
    content: CONTENT.replace("30 秒", "90 秒"),
  });
  await button(page, "保存する").click();
  await expect(panel(page)).toBeFocused();

  // 書き始めたときと同じ内容になるところを、通り過ぎる。カーソルの場所も変わらない
  await title(page).press("End");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
  await expect(title(page)).toHaveValue("切り");
  await body(page).press("Control+Home");
  for (const key of ["ArrowDown", "ArrowDown", "Delete", "Delete", "3", "0", "0"]) {
    await page.keyboard.press(key);
  }
  await expect(body(page)).toHaveValue(CONTENT.replace("30 秒", "300 秒"));

  // ほかの人がまた保存した後で開き直しても、選んでいないところは、書いたままにする
  await title(page).fill("切り替え");
  await saveByOther(request, path, { author: "Mori" });
  await page.reload();
  await expect(panel(page).getByRole("heading", { level: 3 })).toHaveText([
    "タイトル",
    "本文の 3 行目",
  ]);
  await expect(title(page)).toHaveValue("切り替え");

  // 1 回目で選んだものが消え、2 回目は、同じ場所に来た次のボタンや、欄に当たる
  const choose = panel(page).getByRole("button", { name: "今の記事に合わせる", exact: true });
  await choose.first().dblclick();
  await expect(title(page)).toHaveValue("安全な切り替え");
  await expect(panel(page).getByRole("heading", { level: 3 })).toHaveText(["本文の 3 行目"]);
  await expect(body(page)).toHaveValue(CONTENT.replace("30 秒", "300 秒"));
  await choose.dblclick();
  await expect(panel(page)).toHaveCount(0);
  await expect(settled(page)).toContainText("保存するものはありません");
  await expect(body(page)).toHaveValue(CONTENT.replace("30 秒", "90 秒"));
  await expect(page.getByRole("radio", { name: "DevOps" })).toBeChecked();
});

test("編集している間に記事が消されても、書いたものは残り、新しい記事として公開できる", async ({
  page,
  request,
  post,
  discard,
}) => {
  const path = await post("題名", CONTENT);
  await page.goto(`${path}/edit`);
  await title(page).fill("書き直した題名");
  await removeByOther(request, path);
  await button(page, "保存する").press("Enter");
  const deleted = page.getByRole("region", { name: "この記事は、削除されています" });
  await expect(deleted).toBeFocused();
  await expect(title(page)).toHaveValue("書き直した題名");
  await expectAccessible(page);

  // 閉じてから、また開いても残っている
  expect((await page.goto(`${path}/edit`))?.status()).toBe(404);
  await expect(deleted).toBeVisible();
  await expect(title(page)).toHaveValue("書き直した題名");
  await button(page, "新しい記事として公開する").click();
  await expect(heading(page)).toHaveText("書き直した題名");
  discard(new URL(page.url()).pathname);
  await expect(reader(page)).toContainText("30 秒だけ待つ。");

  await page.goto(`${path}/edit`);
  await expect(page.getByRole("heading", { name: "このページはありません" })).toBeVisible();
});

test("読んでいた記事が消された後で、編集を続けようとすると、すぐに消されていることが分かる", async ({
  page,
  request,
  post,
}) => {
  const path = await post("題名", CONTENT);
  await page.goto(`${path}/edit`);
  await title(page).fill("書き直した題名");
  await link(page, "記事に戻る").click();
  await expect(reader(page)).toContainText("30 秒だけ待つ。");
  await removeByOther(request, path);
  await link(page, "編集を続ける").click();

  await expect(page.getByRole("region", { name: "この記事は、削除されています" })).toBeVisible();
  await expect(title(page)).toHaveValue("書き直した題名");
});

test("返事を待つ間に移った先で、返事が届かないと分かっても、続きを書く画面に戻れる", async ({
  page,
  post,
}) => {
  const path = await post("題名", CONTENT);
  let fail = () => {};
  await page.route(`**/api/v1${path}`, (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    fail = () => void route.abort();
  });
  await page.goto(`${path}/edit?sort=oldest`);
  await title(page).fill("新しい題名");
  await button(page, "保存する").click();
  await link(page, "記事に戻る").click();
  await expect(heading(page)).toHaveText("題名");
  fail();

  await expect(notice(page)).toContainText("保存できたか、分かりません");
  await link(page, "編集する画面を開く").click();
  await expect(page).toHaveURL(`${path}/edit?sort=oldest`);
  await expect(title(page)).toHaveValue("新しい題名");
  await expect(notice(page)).toHaveText("");
});

test("画面が小さく、文字が大きくても、移った先で、保存できなかったわけを始めから読める", async ({
  page,
  request,
  post,
}) => {
  const path = await post("題名", CONTENT);
  let answer = () => {};
  await page.route(`**/api/v1${path}`, (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    answer = () => void route.continue();
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" }); // 動いている途中の場所を測らない
  await page.goto(`${path}/edit`);
  await title(page).fill("新しい題名");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await button(page, "保存する").click();
  await link(page, "記事に戻る").click();
  await expect(heading(page)).toHaveText("題名");
  await removeByOther(request, path);
  answer();

  const text = notice(page).getByText("保存する前に、記事が削除されていました。");
  await expect(text).toBeVisible();
  expect(await top(text)).toBeGreaterThan(0);
  const open = link(page, "編集する画面を開く");
  await open.focus();
  await expect(open).toBeInViewport({ ratio: 1 });
  expect(await width(page)).toBe(320);
});

test("狭い画面で、長い記事の終わりから編集を始めても、画面の始めから開く", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(await post("題名", "長い本文\n\n".repeat(30)));
  await link(page, "編集").click();

  await expect(page.getByRole("heading", { name: "記事を編集" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("狭い画面でも、横にはみ出さずに、編集して、両方の内容を見比べられる", async ({
  page,
  request,
  post,
}) => {
  const path = await post("題名", CONTENT);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(path);
  expect(await width(page)).toBe(320);
  await link(page, "編集").click();
  await body(page).fill(CONTENT.replace("30 秒だけ待つ。", "a".repeat(100)));
  await saveByOther(request, path, { content: CONTENT.replace("30 秒", "60 秒") });
  await button(page, "保存する").click();

  await expect(panel(page)).toBeFocused();
  await expect(panel(page).getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
  const phrase = panel(page).getByText("違うところがあります", { exact: true });
  expect(await phrase.evaluate((text) => text.getClientRects().length)).toBe(1); // 途中で折り返さない
  const theirs = panel(page).getByRole("group", { name: "今の記事" });
  const mine = panel(page).getByRole("group", { name: "あなたの変更" });
  expect(await top(theirs)).toBeLessThan(await top(mine)); // 上下に並ぶ
  expect(await width(page)).toBe(320);
  await expectAccessible(page);

  // 文字を 2 倍に拡大しても、はみ出さない。保存した後の知らせも、同じ
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  expect(await width(page)).toBe(320);
  await panel(page).getByRole("button", { name: "上書きして保存する" }).click();
  await expect(notice(page)).toContainText("保存しました");
  await expect(page.getByRole("button", { name: "お知らせを閉じる" })).toBeInViewport({ ratio: 1 });
  await expect(reader(page)).toContainText("a".repeat(100));
  expect(await width(page)).toBe(320);
});

test("キーボードだけで、記事から編集の画面へ移り、保存して戻れる", async ({ page, post }) => {
  await page.goto(await post("題名", CONTENT));
  await tabTo(page, link(page, "編集"));
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeEditable();
  await tabTo(page, title(page));
  await page.keyboard.press("End");
  await page.keyboard.type("の続き");
  await page.keyboard.press("Enter"); // ここでは、まだ保存しない
  await tabTo(page, button(page, "保存する"));
  await page.keyboard.press("Enter");

  await expect(heading(page)).toHaveText("題名の続き");
});

for (const id of ["999999999", "abc", "%ff"]) {
  test(`記事のない URL（/articles/${id}/edit）を開くと、404 で伝える`, async ({ page }) => {
    const response = await page.goto(`/articles/${id}/edit`);

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "このページはありません" })).toBeVisible();
  });
}
