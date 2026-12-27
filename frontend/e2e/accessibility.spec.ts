import { expect, type Page, test } from "@playwright/test";
import { expectAccessible } from "./accessibility";

const PAGES: [name: string, path: string, prepare?: (page: Page) => Promise<void>][] = [
  ["最初の画面", "/"],
  [
    "新しい記事を一覧にした、最初の画面",
    "/",
    (page) => page.getByRole("button", { name: "一覧", exact: true }).click(),
  ],
  ["すべての記事を並べた画面", "/articles"],
  [
    "絞り込んで、著者の一覧を開いた画面",
    "/articles?category=Backend&author=Sato",
    (page) => page.locator("summary", { hasText: "著者" }).click(),
  ],
  ["近い順に並べた画面", "/?q=デプロイ中にサービスを止めたくない"],
  [
    "質問から離れた記事も広げた画面",
    "/?q=デプロイ中にサービスを止めたくない",
    (page) => page.getByText("質問から離れた記事も見る").click(),
  ],
  [
    "近い記事がないときに、近い順の一覧を開いた画面",
    "/?q=今日の夕飯のレシピを教えて",
    (page) => page.getByText("それでも、近い順に見る").click(),
  ],
  ["語を含む記事を並べた画面", "/?q=PostgreSQL&mode=keyword"],
  ["語を含む記事がない画面", "/?q=データベース&mode=keyword"],
  ["質問した答えの横で、記事を開いた画面", "/articles/940?q=デプロイ中にサービスを止めたくない"],
  [
    "狭い画面で、記事を開いた画面",
    "/articles/940",
    (page) => page.setViewportSize({ width: 390, height: 844 }),
  ],
  [
    "記事を削除する前に、確かめている画面",
    "/articles/940",
    (page) => page.getByRole("button", { name: "この記事を削除" }).click(),
  ],
  [
    "記事を書いている画面",
    "/articles/new",
    async (page) => {
      await page.getByRole("textbox", { name: "本文" }).fill("## 流れ\n\n新しい版を先に起動する");
      await expect(page.getByRole("heading", { name: "流れ" })).toBeVisible();
    },
  ],
  [
    "記事を編集している画面",
    "/articles/940/edit",
    // 動き出すまでは、押せない印に、灰色にしてある
    (page) =>
      expect(page.getByRole("button", { name: "保存する" }).last()).toHaveAttribute(
        "aria-disabled",
        "false",
      ),
  ],
  [
    "ほかの人と同じところを直していた画面",
    "/articles/940/edit",
    async (page) => {
      // 今の記事とは違うものを直した書きかけが、残っていたことにする
      const [draft, before] = ["自分", "前"].map((name, i) => ({
        title: `${name}の題名`,
        content: `${name}の本文`,
        author: `${name}の著者`,
        category: `${name}のカテゴリ`,
        published_at: `2020-01-0${i + 1}T09:00`,
      }));
      const base = { article: { ...before, version: 0 }, unsettled: [] };
      const kept = JSON.stringify({ written: { draft, base } });
      await page.evaluate((kept) => localStorage.setItem("draft:940", kept), kept);
      await page.reload();
      await expect(page.getByRole("group", { name: "あなたの変更" })).toHaveCount(5);
    },
  ],
  ["ない URL を開いた画面", "/nothing"],
];

for (const [scheme, colorScheme] of [
  ["明るい配色", "light"],
  ["暗い配色", "dark"],
] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme });

    for (const [name, path, prepare] of PAGES) {
      test(`${name}に、機械で見つけられる使いにくさがない`, async ({ page }) => {
        await page.goto(path);
        await prepare?.(page);
        await expectAccessible(page);
      });
    }
  });
}

test("OS で「コントラストを上げる」を選んだ人には、欄の枠を濃くする", async ({ page }) => {
  await page.emulateMedia({ contrast: "more" });
  await page.goto("/articles/new");

  const author = page.getByRole("combobox", { name: "著者" });
  await expect(author).toHaveCSS("box-shadow", /rgb\(120, 131, 143\)/);
});

test("OS の高コントラストでも、長い題名が、書く欄からはみ出さない", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/articles/new");

  const title = page.getByRole("textbox", { name: "タイトル" });
  await title.fill("長い題名".repeat(20));
  expect(await title.evaluate((box) => box.scrollHeight - box.clientHeight)).toBe(0);
});

test("OS の高コントラストでも、選んでいる探し方に枠が付く", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");

  await expect(page.getByText("意味で探す", { exact: true })).toHaveCSS("border-top-width", "1px");
  await expect(page.getByText("キーワード", { exact: true })).toHaveCSS("border-top-width", "0px");
});
