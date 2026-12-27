import { expect, type Page } from "@playwright/test";
import { deferred } from "@/test/deferred";
import { expectAccessible } from "./accessibility";
import {
  heading,
  link,
  reader,
  results,
  rows,
  tabTo,
  test,
  top,
  untilAlive,
  width,
} from "./support";

const title = (page: Page) => page.getByRole("textbox", { name: "タイトル" });
const body = (page: Page) => page.getByRole("textbox", { name: "本文" });
const author = (page: Page) => page.getByRole("combobox", { name: "著者" });
const category = (page: Page, name: string) => page.getByRole("radio", { name });
const preview = (page: Page) => page.getByRole("region", { name: "読む人からの見え方" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** 欄のそばに出た、直してほしいこと */
const mistakes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[aria-invalid="true"]')].map(
      (field) => document.getElementById(field.getAttribute("aria-describedby")!)?.textContent,
    ),
  );

test("仕上がりを見ながら書いて公開すると、その記事が開き、一覧にも並ぶ", async ({
  page,
  discard,
}) => {
  await page.goto("/articles");
  await link(page, "記事を書く").click();
  await expect(page).toHaveURL("/articles/new");
  await expect(page).toHaveTitle("記事を書く | TechInsight");
  await expect(link(page, "記事を書く")).toHaveCount(0);

  await expect(title(page)).toBeFocused(); // すぐに書き始められる
  await page.keyboard.type("止めずにリリースする: 切り替えの手順");
  await body(page).fill("## 流れ\n\n新しい版を**先に**起動する。\n\n```yaml\nreplicas: 3\n```");
  await expect(preview(page).getByRole("heading", { name: "流れ" })).toBeVisible();
  await expect(preview(page).locator("strong")).toHaveText("先に");
  await expect(preview(page).getByRole("group", { name: "コード（yaml）" })).toBeVisible();
  await author(page).fill("Mori");
  await category(page, "DevOps").check();
  await button(page, "公開する").click();

  await expect(page).toHaveURL(/\/articles\/\d+$/);
  discard(new URL(page.url()).pathname);
  await expect(heading(page)).toHaveText("止めずにリリースする: 切り替えの手順");
  await expect(reader(page).locator("strong")).toHaveText("先に");

  // 「戻る」と、公開した内容の残った書く画面ではなく、その前の一覧に戻る
  await page.goBack();
  await expect(page).toHaveURL("/articles");
  await expect(rows(page).first()).toHaveText("止めずにリリースする: 切り替えの手順");
  await expect(results(page)).toContainText("1,001 件");

  // 次の記事は、著者の名前だけが入ったところから書き始められる
  await link(page, "記事を書く").click();
  await expect(author(page)).toHaveValue("Mori");
  await expect(title(page)).toHaveValue("");
  await expect(body(page)).toHaveValue("");
  await expect(category(page, "DevOps")).not.toBeChecked();
});

test("ほかの画面から移ってきて、書けるようになった瞬間に打っても、文字が消えない", async ({
  page,
}) => {
  await page.goto("/");
  await untilAlive(link(page, "記事を書く"));
  await page.evaluate(() => {
    new MutationObserver((_, observer) => {
      const title = document.querySelector<HTMLElement>("form textarea:enabled");
      if (!title) return;
      observer.disconnect();
      title.focus();
      for (const letter of "題名") document.execCommand("insertText", false, letter);
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await link(page, "記事を書く").click();

  await expect(title(page)).toHaveValue("題名");
});

test("書きかけは、再読み込みしても、閉じて開き直しても残る", async ({ page, context }) => {
  await page.goto("/articles/new");
  await title(page).fill("書きかけの題名");
  await body(page).fill("書きかけの本文");
  await author(page).fill("Mori");
  await category(page, "Frontend").check();
  await page.getByRole("radio", { name: "選ぶ" }).check();
  await page.getByLabel("選んだ日時").fill("2025-04-01T10:30");

  await page.reload();
  await expect(preview(page)).toHaveText("書きかけの本文");
  await page.close();

  const [first, second] = [await context.newPage(), await context.newPage()];
  for (const tab of [first, second]) {
    await tab.goto("/articles/new");
    await expect(title(tab)).toHaveValue("書きかけの題名");
    await expect(body(tab)).toHaveValue("書きかけの本文");
    await expect(author(tab)).toHaveValue("Mori");
    await expect(category(tab, "Frontend")).toBeChecked();
    await expect(tab.getByLabel("選んだ日時")).toHaveValue("2025-04-01T10:30");
  }

  // 2 つのタブで開いても、後から書いたほうが、先に書いたものを消すことはない
  await title(first).fill("書き直した題名");
  await expect(title(second)).toHaveValue("書き直した題名");
  await body(second).fill("書き足した本文");
  await expect(body(first)).toHaveValue("書き足した本文");
  await expect(title(first)).toHaveValue("書き直した題名");
});

test("すべて消しても、次に何かを書くまでは、元に戻せる", async ({ page, context }) => {
  await page.goto("/articles/new");
  await expect(button(page, "すべて消す")).toHaveCount(0); // 消すものがない
  await title(page).fill("題名");
  await category(page, "Backend").check();

  await button(page, "すべて消す").press("Enter");
  await expect(title(page)).toHaveValue("");
  await expect(category(page, "Backend")).not.toBeChecked();
  const restore = button(page, "消したものを元に戻す");
  await expect(restore).toBeFocused();
  await page.reload(); // 画面を開き直しても、まだ戻せる
  await restore.press("Enter");
  await expect(title(page)).toHaveValue("題名");
  await expect(category(page, "Backend")).toBeChecked();

  // ほかのタブで書いたときも、それを消してしまわないように、戻せなくする
  await button(page, "すべて消す").click();
  await expect(restore).toBeVisible();
  const other = await context.newPage();
  await other.goto("/articles/new");
  await title(other).fill("別の題名");
  await expect(title(page)).toHaveValue("別の題名");
  await expect(restore).toHaveCount(0);
});

test("足りない項目があれば、それぞれの欄のそばで伝え、最初の欄へ移る", async ({ page }) => {
  await page.goto("/articles/new");
  await body(page).fill("本文");
  await page.getByRole("radio", { name: "選ぶ" }).check();
  await page.getByLabel("選んだ日時").fill("");
  await button(page, "公開する").click();

  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAccessibleDescription("入力してください");
  const texts = ["入力してください", "入力してください", "選んでください", "日時を選んでください"];
  expect(await mistakes(page)).toEqual(texts);
  const summary = page.getByRole("group", { name: "直すところが 4 つあります" });
  await expect(summary.getByRole("button")).toHaveText([
    "タイトル",
    "著者",
    "カテゴリ",
    "公開日時",
  ]);
  await expectAccessible(page);

  // まとめからも、その欄へ移れる
  await summary.getByRole("button", { name: "公開日時" }).click();
  await expect(page.getByLabel("選んだ日時")).toBeFocused();
  await summary.getByRole("button", { name: "タイトル" }).click();
  await expect(title(page)).toBeFocused();

  // 直したところから、消えていく
  await page.keyboard.type("題名");
  await expect.poll(() => mistakes(page)).toEqual(texts.slice(1));
  await category(page, "Backend").check();
  await expect.poll(() => mistakes(page)).toEqual(["入力してください", "日時を選んでください"]);
  await button(page, "公開する").click();
  await expect(author(page)).toBeFocused();
});

test("API から返事がなければ理由を伝え、書いたものを残す", async ({ page, discard }) => {
  await page.goto("/articles/new");
  await title(page).fill("題名");
  await body(page).fill("本文");
  await author(page).fill("Mori");
  await category(page, "Backend").check();
  await page.route("**/api/v1/articles", (route) => route.abort());
  await button(page, "公開する").click();

  const form = page.getByRole("main");
  await expect(form.getByRole("alert")).toContainText("API から返事がありません");
  await expect(button(page, "公開する")).toBeFocused();
  await expect(body(page)).toHaveValue("本文");
  await expect(body(page)).toBeEditable();

  await page.unroute("**/api/v1/articles");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/articles\/\d+$/);
  discard(new URL(page.url()).pathname);
});

test("公開の返事だけが届かなくても、続けて公開すると、記事は 1 件しかできない", async ({
  page,
  request,
  discard,
}) => {
  const name = "返事の届かない人";
  await page.goto("/articles/new");
  await title(page).fill("題名");
  await body(page).fill("本文");
  await author(page).fill(name);
  await category(page, "Backend").check();
  await page.route(
    "**/api/v1/articles",
    async (route) => {
      await route.fetch(); // 記事はできている
      await route.abort();
    },
    { times: 1 },
  );
  await body(page).press("ControlOrMeta+Enter");
  const reason = page.getByRole("main").getByRole("alert");
  await expect(reason).toContainText("公開できたか、分かりません");

  await page.reload(); // 閉じて、開き直しても変わらない
  await expect(reason).toContainText("そのまま、もう一度公開してください。");
  await body(page).press("ControlOrMeta+Enter");
  await expect(heading(page)).toHaveText("題名");
  const posted = await request.get(`/api/v1/articles?${new URLSearchParams({ author: name })}`);
  const { items } = await posted.json();
  for (const { id } of items) discard(`/articles/${id}`);
  expect(items).toHaveLength(1);
});

test("返事を待つ間にほかの画面へ移っても、戻ると、その続きから始まる", async ({
  page,
  discard,
}) => {
  let posts = 0;
  let answer = deferred<void>();
  await page.route("**/api/v1/articles", async (route) => {
    posts++;
    await answer.promise;
    await route.continue();
  });
  await page.goto("/articles/new");
  await title(page).fill("題名");
  await body(page).fill("本文");
  await category(page, "Backend").check();

  // ほかの画面にいる間に断られても、戻ると理由が分かる
  await button(page, "公開する").click();
  await link(page, "一覧に戻る").click();
  await expect(page).toHaveURL("/articles");
  const refused = page.waitForResponse("**/api/v1/articles");
  answer.resolve();
  await refused;
  await link(page, "続きを書く").click();
  await expect(author(page)).toHaveAccessibleDescription("入力してください");
  await expect(author(page)).toBeFocused();

  // まだ返事がなければ、もう一度は公開できない。公開できたら、その記事を開く
  answer = deferred();
  await page.keyboard.type("Mori");
  await button(page, "公開する").click();
  await link(page, "一覧に戻る").click();
  await link(page, "続きを書く").click();
  await expect(title(page)).toHaveValue("題名");
  await expect(title(page)).toBeDisabled();
  await button(page, "公開しています…").press("Enter");
  answer.resolve();
  await expect(heading(page)).toHaveText("題名");
  discard(new URL(page.url()).pathname);
  expect(posts).toBe(2);
});

test("再読み込みの後に公開し、返事を待つ間に「戻る」を押しても、公開したことを伝える", async ({
  page,
  discard,
}) => {
  await page.goto("/articles");
  await link(page, "記事を書く").click();
  await expect(title(page)).toBeEditable();
  await page.reload();
  await title(page).fill("題名");
  await body(page).fill("本文");
  await author(page).fill("Mori");
  await category(page, "Backend").check();

  const answer = deferred<void>();
  await page.route("**/api/v1/articles", async (route) => {
    await answer.promise;
    await route.continue();
  });
  const posted = page.waitForResponse("**/api/v1/articles");
  await button(page, "公開する").click();
  await page.goBack();
  await expect(results(page)).toBeVisible();
  answer.resolve();

  discard(`/articles/${(await (await posted).json()).id}`);
  await expect(page.getByRole("region", { name: "お知らせ" })).toContainText("公開しました");
});

test("長い本文でも、書いているところが、仕上がりの中でも見える", async ({ page }) => {
  await page.goto("/articles/new");
  const sections = Array.from({ length: 40 }, (_, i) => `## 節 ${i}\n\n${"長い段落。".repeat(60)}`);
  await body(page).fill(sections.join("\n\n") + "\n\n最後の行");
  await expect(preview(page).getByText("最後の行")).toBeInViewport({ ratio: 1 });

  // 途中へ移っても、付いてくる
  await body(page).press("ControlOrMeta+Home");
  await expect(preview(page).getByRole("heading", { name: "節 0", exact: true })).toBeInViewport();
  await body(page).evaluate((field: HTMLTextAreaElement) => {
    const position = field.value.indexOf("## 節 20");
    field.setSelectionRange(position, position);
  });
  await page.keyboard.press("ArrowRight");
  const middle = preview(page).getByRole("heading", { name: "節 20", exact: true });
  await expect(middle).toBeInViewport({ ratio: 1 });

  // 見えている間は、書いても動かさない
  const height = await top(middle);
  await page.keyboard.press("End");
  await page.keyboard.type("を書き足した");
  await expect(middle).toHaveCount(0);
  expect(await top(preview(page).getByRole("heading", { name: "節 20を書き足した" }))).toBe(height);
});

test("書式のボタンで印を付け、「元に戻す」で戻せる", async ({ page }) => {
  await page.goto("/articles/new");
  await body(page).fill("新しい版を先に起動する");
  await body(page).evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(5, 7));
  await button(page, "太字").click();
  await expect(body(page)).toHaveValue("新しい版を**先に**起動する");
  await expect(body(page)).toBeFocused();
  await expect(preview(page).locator("strong")).toHaveText("先に");

  await button(page, "太字").click(); // もう一度押すと、外れる
  await expect(body(page)).toHaveValue("新しい版を先に起動する");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(body(page)).toHaveValue("新しい版を**先に**起動する");

  // キーボードだけでも使える。Tab キーで止まるのは 1 か所で、その中は矢印キーで選ぶ
  await page.keyboard.press("Shift+Tab");
  await expect(button(page, "太字")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(button(page, "コード")).toBeFocused();
  await page.keyboard.press("End");
  await expect(button(page, "リンク")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(button(page, "見出し")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(body(page)).toHaveValue("## 新しい版を**先に**起動する");
});

test("左右に並ばない画面では、書くことと、見え方を見ることを切り替える", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/articles/new");
  const [source, result] = [
    page.getByRole("radio", { name: "書く" }),
    page.getByRole("radio", { name: "見え方" }),
  ];
  await body(page).fill("## 見出し\n\n本文");
  await expect(preview(page)).toBeHidden();
  await result.check();
  await expect(preview(page).getByRole("heading", { name: "見出し" })).toBeVisible();
  await expect(body(page)).toBeHidden();
  expect(await width(page)).toBe(320);
  await source.check();
  await body(page).fill("");

  // 見え方を見ているときに、本文の間違いが分かったら、書くほうに戻す
  await title(page).fill("題名");
  await result.check();
  await button(page, "公開する").click();
  await expect(body(page)).toBeFocused();
  await expect(source).toBeChecked();
  expect(await width(page)).toBe(320);
  await result.check();
  await page
    .getByRole("group", { name: /^直すところが/ })
    .getByRole("button", { name: "本文" })
    .click();
  await expect(body(page)).toBeFocused();

  // 文字を 2 倍に拡大しても、横にはみ出さない
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  expect(await width(page)).toBe(320);
});

test("キーボードだけで、題名から公開まで進める", async ({ page, discard }) => {
  let posts = 0;
  page.on("request", (request) => request.method() === "POST" && posts++);
  await page.goto("/articles/new");
  await expect(title(page)).toBeFocused();
  await page.keyboard.type("題名");
  await page.keyboard.press("Enter"); // 改行も、公開もしない
  await tabTo(page, body(page));
  await page.keyboard.type("本文");
  await tabTo(page, author(page));
  await page.keyboard.type("Sato");
  await page.keyboard.press("Enter"); // ここでも、まだ公開しない
  await tabTo(page, category(page, "AI/ML"));
  await page.keyboard.press("ArrowRight");
  await expect(category(page, "Backend")).toBeChecked();
  await tabTo(page, button(page, "公開する"));
  expect(posts).toBe(0);
  await page.keyboard.press("Enter");

  await expect(heading(page)).toHaveText("題名");
  discard(new URL(page.url()).pathname);
});

test("書きかけを残せないブラウザーでは、閉じると消えることを伝える", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("いっぱい", "QuotaExceededError");
    };
  });
  await page.goto("/articles/new");
  await title(page).fill("題名");

  await expect(page.getByRole("main").getByRole("alert")).toContainText("書きかけを残せません");
  await expect(title(page)).toHaveValue("題名");
});

test("JavaScript が動くまでは、書いたものが消えないように、書けないままにしておく", async ({
  page,
}) => {
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/articles/new");

  await expect(title(page)).toBeDisabled();
  await expect(category(page, "Backend")).toBeDisabled();
});
