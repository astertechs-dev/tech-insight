import { expect, test as base, type Locator, type Page } from "@playwright/test";

type Fixtures = {
  /** 記事の URL を渡すと、終わったら消す。ほかのテストは、1,000 件を前提にしている */
  discard: (path: string) => void;
  /** 記事を投稿し、その URL を答える。終わったら消す */
  post: (title: string, content: string) => Promise<string>;
};

export const test = base.extend<Fixtures>({
  discard: async ({ request }, provide) => {
    const paths: string[] = [];
    await provide((path) => void paths.push(path));
    for (const path of paths) {
      const { version } = await (await request.get(`/api/v1${path}`)).json();
      await request.delete(`/api/v1${path}?version=${version}`);
    }
  },
  post: async ({ request, discard }, provide) => {
    const others = { author: "Tanaka", category: "DevOps", published_at: "2020-01-01T09:00" };
    await provide(async (title, content) => {
      const response = await request.post("/api/v1/articles", {
        data: { title, content, ...others },
      });
      const path = `/articles/${(await response.json()).id}`;
      discard(path);
      return path;
    });
  },
});

/** 質問した答えの URL */
export const pathTo = (conditions: Record<string, string>) =>
  `/?${new URLSearchParams(conditions)}`;

export const link = (page: Page, name: string | RegExp) =>
  page.getByRole("link", { name, exact: true });

/** 探したいことを書く欄 */
export const box = (page: Page) => page.getByRole("searchbox", { name: "解決したいこと" });
/** はじめの画面の、探し方 */
export const mode = (page: Page, name: "意味で探す" | "キーワード") =>
  page.getByRole("radio", { name });
/** 探した結果の、探し方 */
export const method = (page: Page, name: "意味" | "キーワード") =>
  page.getByRole("group", { name: "探し方" }).getByRole("link", { name, exact: true });

/** はじめの画面に並んだ、新しい記事のリンク */
export const cards = (page: Page) =>
  page.getByRole("region", { name: "新しい記事" }).getByRole("heading").getByRole("link");
/** はじめの画面の、新しい記事の並べ方 */
export const view = (page: Page, name: "カード" | "一覧") =>
  page.getByRole("group", { name: "並べ方" }).getByRole("button", { name, exact: true });
/** 一覧の見出し。件数、絞り込み、探し方がある */
export const overview = (page: Page) => page.getByRole("group", { name: "結果と絞り込み" });
/** 記事の一覧。幅の狭い画面では、記事を開くと隠れる */
export const results = (page: Page) => page.getByRole("region", { name: "記事の一覧" });
/** 一覧に並んだ記事のリンク */
export const rows = (page: Page) => results(page).getByRole("heading").getByRole("link");
/** 一覧の、横に見せている記事の行 */
export const current = (page: Page) => results(page).locator("li[data-open]");
/** 一覧を送った量 */
export const scrolled = (page: Page) =>
  results(page)
    .getByRole("group", { name: "一覧" })
    .evaluate((list) => {
      let frame = list.parentElement!;
      while (getComputedStyle(frame).overflowY !== "auto") frame = frame.parentElement!;
      return frame.scrollTop;
    });

/** 一覧と並んでいる記事から、一覧へ現在地を移す。リンクは、キーボードで選んだときだけ見える */
export const back = (page: Page) => link(page, "一覧に戻る").press("Enter");

/** 開いている記事 */
export const reader = (page: Page) => page.getByRole("article");
/** 開いている記事の題名 */
export const heading = (page: Page) => reader(page).getByRole("heading", { level: 1 });
/** 意味で探した答え。件数は、計算する機械のわずかな違いで 1 件ほど変わりうるので、決め打ちにしない */
export const near = (page: Page) =>
  page.getByRole("heading", { name: /^近い記事が \d+ 件(、主題は \d+ つ)?あります$/ });

/** 画面の上からの高さ */
export const top = async (target: Locator) => (await target.boundingBox())?.y ?? NaN;

/** 画面の中身の幅。見えている幅より大きければ、横にはみ出している */
export const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

/** Tab キーだけで、その部品か、その文字で始まるところまで進む。ページの終わりまで来たら、始めには戻らない。 */
export async function tabTo(page: Page, target: Locator | string, key = "Tab") {
  const focused = page.locator(":focus");
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press(key);
    if (!(await page.evaluate(() => document.hasFocus()))) break;
    const arrived =
      typeof target === "string"
        ? (await focused.textContent())?.startsWith(target)
        : (await target.and(focused).count()) > 0;
    if (arrived) return;
  }
  throw new Error(`${key} キーで ${target} まで進めない`);
}

/** 再読み込みし、Next.js が URL の変化を見始めるまで待つ */
export async function reload(page: Page) {
  await page.reload();
  await page.waitForFunction(() => Object.hasOwn(window.history, "replaceState"));
}

/** React がその部品を受け持つまで待つ。受け持った要素には、印が付く。 */
export const untilAlive = (target: Locator) =>
  expect
    .poll(() =>
      target.evaluate((node) => Object.keys(node).some((key) => key.startsWith("__reactProps"))),
    )
    .toBe(true);
