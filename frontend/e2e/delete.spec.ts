import { expect, type Locator, type Page } from "@playwright/test";
import { deferred } from "@/test/deferred";
import {
  box,
  heading,
  link,
  overview,
  pathTo,
  reader,
  results,
  rows,
  tabTo,
  test,
  top,
  width,
} from "./support";

/** リンクの多い本文 */
const LINKS = Array.from({ length: 30 }, (_, i) => `- [資料 ${i}](https://example.com/${i})`);

const start = (page: Page) => page.getByRole("button", { name: "この記事を削除" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "この記事を削除しますか？" });
const choice = (page: Page, name: string) => dialog(page).getByRole("button", { name });
const notice = (page: Page) => page.getByRole("region", { name: "お知らせ" });
const undo = (page: Page) => notice(page).getByRole("button", { name: "元に戻す" });
/** その部品が、お知らせの後ろに隠れていないか */
const clear = async (page: Page, target: Locator) => {
  const part = (await target.boundingBox())!;
  const close = page.getByRole("button", { name: "お知らせを閉じる" });
  const card = (await notice(page).locator("div", { has: close }).first().boundingBox())!;
  return (
    part.y + part.height < card.y || card.y + card.height < part.y || part.x + part.width < card.x
  );
};
/** Tab キーで移っていき、移った先が、お知らせの後ろに隠れないことを確かめる */
const walk = async (page: Page, steps: number) => {
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Tab");
    await expect.poll(() => clear(page, page.locator(":focus"))).toBe(true);
  }
};
/** 一覧の行を、画面の上からその高さに見せる */
const place = async (row: Locator, height: number) => {
  const down = (await top(row)) - height;
  await row.page().evaluate((down) => window.scrollBy(0, down), down);
  await expect.poll(() => top(row)).toBeCloseTo(height, 0);
};
/** 一覧の行を、その高さに見せたまま押して、記事を開く。`row.click()` は、押す前に画面を送ることがある */
const openAt = async (row: Locator, height: number) => {
  await place(row, height);
  const { x, y } = (await row.boundingBox())!;
  await row.page().mouse.click(x + 4, y + 4);
};
/** 本文が届くのを待つ */
const read = (page: Page, text: string) => expect(reader(page).getByText(text)).toBeVisible();
/** 本文が「消す本文」の記事を開いて消し、お知らせを出す */
const remove = async (page: Page, path: string) => {
  await page.goto(path);
  await read(page, "消す本文");
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(undo(page)).toBeVisible();
  await expect(overview(page)).toBeVisible(); // 狭い画面では、一覧に戻るまで隠れている
};

/** 元に戻せないことを伝える、長いお知らせに替える */
const lengthen = async (page: Page) => {
  await page.route("**/restore", (route) => route.abort());
  await undo(page).click();
  await expect(notice(page)).toContainText("元に戻せたか、分かりません");
};

for (const [screen, viewport] of [
  ["一覧の横に記事が並ぶ画面", { width: 1440, height: 900 }],
  ["記事だけが見える狭い画面", { width: 390, height: 700 }],
] as const) {
  test.describe(screen, () => {
    test.use({ viewport });

    test("どの記事なのかを確かめて消すと、一覧の同じところに戻り、その記事だけがなくなっている", async ({
      page,
      post,
    }) => {
      const path = await post("消す記事: 副題", "消す記事の本文");
      const list = "/articles?category=DevOps&author=Tanaka&sort=oldest";
      await page.goto(list);
      const row = link(page, /^消す記事/);
      const next = rows(page).nth(1);
      const following = await next.getAttribute("href");
      await row.scrollIntoViewIfNeeded();
      const before = await top(row);
      await row.click();
      await read(page, "消す記事の本文");
      const height = (await row.isVisible()) ? await top(row) : before;

      await start(page).click();
      await expect(dialog(page)).toHaveAccessibleDescription(
        /^消す記事 ?: 副題 DevOps Tanaka 2020\/1\/1 削除した直後なら、元に戻せます。$/,
      );
      await expect(dialog(page)).toBeInViewport({ ratio: 1 });
      await choice(page, "削除する").click();

      await expect(page).toHaveURL(list);
      await expect(notice(page)).toContainText("削除しました");
      await expect(row).toHaveCount(0);
      // 消した行のあったところに、次の記事が上がってくる。
      await expect(rows(page).first()).toHaveAttribute("href", following!);
      await expect(rows(page).first()).toBeFocused();
      expect(Math.abs((await top(rows(page).first())) - height)).toBeLessThan(50);
      expect((await page.request.get(`/api/v1${path}`)).status()).toBe(404);
      await box(page).click({ trial: true }); // お知らせが重ならず、続けて質問できる
    });
  });
}

for (const [width, height] of [
  [320, 640], // 質問の欄が、下に留まる
  [320, 568], // 質問の欄は、一覧の終わりにある
  [1440, 900], // 記事の側に、お知らせが出る
] as const) {
  test(`${width}×${height} の画面で、長いお知らせが出ていても、終わりまで送れば、すべて見える`, async ({
    page,
    post,
  }) => {
    await page.setViewportSize({ width, height });
    await remove(page, await post("消して続ける記事", "消す本文"));
    await lengthen(page);

    const seen = async (last: Locator) => {
      await last.evaluate((element) => {
        for (let frame = element.parentElement; frame; frame = frame.parentElement)
          frame.scrollTop = frame.scrollHeight;
      });
      return clear(page, last);
    };
    expect(await seen(link(page, "次へ"))).toBe(true);
    expect(await seen(box(page))).toBe(true);
    await rows(page).first().click();
    const related = page.getByRole("complementary", { name: "関連する記事" });
    expect(await seen(related.getByRole("link").last())).toBe(true);
    await link(page, "TechInsight").click();
    expect(await seen(link(page, "すべての記事を見る"))).toBe(true);
  });
}

test("お知らせが出ていても、Tab キーで移った先は、その後ろに隠れない", async ({ page, post }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await remove(page, await post("消して続ける記事", "消す本文"));

  await walk(page, 20);
  await link(page, "TechInsight").click();
  await expect(page.getByRole("heading", { name: "何を解決したいですか？" })).toBeVisible();
  await walk(page, 20);
});

test("長いお知らせが出ていても、絞り込みから記事まで、Tab キーで移った先は、その後ろに隠れない", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const q = "デプロイ中にサービスを止めたくない";
  const conditions = { q, category: "DevOps", author: "Tanaka", year: "2020" };
  const path = await post("先に消す記事", "消す本文");
  await post("いちばん近い記事", `${q}ときに読む\n\n${LINKS.join("\n")}`);
  await remove(page, path + pathTo(conditions).slice(1));
  await lengthen(page);
  await read(page, "資料 0");
  await overview(page).focus();
  await walk(page, 30);
});

test("お知らせが出ていても、左右に並べた記事の中で、Tab キーで移った先は、その後ろに隠れない", async ({
  page,
  post,
}) => {
  const path = await post("先に消す記事", "消す本文");
  await post("消した後に開く記事", LINKS.join("\n"));
  await remove(page, `${path}?sort=oldest`);
  await read(page, "資料 0");
  await link(page, "一覧を飛ばして、記事へ移る").press("Enter");
  await walk(page, 30);
});

test("お知らせが出ている間に、下に留めた質問の欄へ書いても、画面は動かない", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await remove(page, await post("消して続ける記事", "消す本文"));
  const place = () => page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo(0, 200));
  await box(page).click();
  await page.keyboard.type("Docker");
  await expect(box(page)).toHaveValue("Docker");
  expect(await place()).toBe(200);
});

test("お知らせの出る高さにある記事を消しても、次に選ばれた記事は、その後ろに隠れない", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // 次に選ばれる記事の行は、消す記事の行よりも高い
  for (let i = 0; i < 12; i++) {
    await post("続けて消す記事".repeat(i % 2 ? 1 : 15), `消す本文 ${i}`);
  }
  await page.goto("/articles?category=DevOps&author=Tanaka&year=2020");
  const row = rows(page).nth(6);
  const next = await rows(page).nth(7).getAttribute("href");
  await openAt(row, 705); // お知らせは、上から 700px のところに出る
  await read(page, "消す本文 5");
  await start(page).click();
  await choice(page, "削除する").click();

  await expect(undo(page)).toBeVisible();
  await expect(row).toHaveAttribute("href", next!);
  await expect(row).toBeFocused();
  await expect.poll(() => clear(page, row)).toBe(true);
});

test("一覧の終わりの記事を消しても、手前の記事は、お知らせの後ろに隠れない", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (let i = 0; i < 12; i++) await post(`続けて消す記事 ${i}`, `消す本文 ${i}`);
  await page.goto("/articles?category=DevOps&author=Tanaka&year=2020");
  const last = await rows(page).nth(10).getAttribute("href");
  await openAt(rows(page).nth(11), 520); // お知らせは、上から 480px のところに出る
  await read(page, "消す本文 0");
  await start(page).click();
  await choice(page, "削除する").click();

  await expect(rows(page)).toHaveCount(11);
  const row = rows(page).last();
  await expect(row).toHaveAttribute("href", last!);
  await expect(row).toBeFocused();
  await expect.poll(() => clear(page, row)).toBe(true);
});

test("一覧にない記事を、関連する記事から開いて消しても、戻った行は、お知らせの後ろに隠れない", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const topic = "玉ねぎを、あめ色になるまで炒める。";
  await post("一覧にない記事", topic);
  for (let i = 0; i < 12; i++) await post(`続けて並ぶ記事 ${i}`, i === 5 ? topic : `本文 ${i}`);
  await page.goto("/articles?q=続けて並ぶ&mode=keyword&author=Tanaka&year=2020");
  await expect(rows(page)).toHaveCount(12);
  const row = link(page, "続けて並ぶ記事 5");
  await openAt(row, 705);
  const related = page.getByRole("complementary", { name: "関連する記事" });
  await link(page, "一覧にない記事").and(related.getByRole("link")).click();
  await expect(heading(page)).toHaveText("一覧にない記事");
  await start(page).click();
  await choice(page, "削除する").click();

  await expect(undo(page)).toBeVisible();
  await expect(row).toBeFocused();
  await expect.poll(() => clear(page, row)).toBe(true);
});

test("お知らせが出ていても、消さずに記事を閉じたら、開く前と同じ高さに戻る", async ({
  page,
  post,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (let i = 0; i < 12; i++) await post(`続けて並ぶ記事 ${i}`, `消す本文 ${i}`);
  await page.goto("/articles?category=DevOps&author=Tanaka&year=2020");
  await remove(page, (await rows(page).first().getAttribute("href"))!);
  await expect(rows(page)).toHaveCount(11);

  const row = rows(page).nth(8);
  for (const height of [640, 690]) {
    await openAt(row, height); // お知らせの上と、一部がお知らせに重なるところ
    await read(page, "消す本文 2");
    await link(page, "一覧に戻る").click();
    await expect(row).toBeFocused();
    await expect(undo(page)).toBeVisible();
    expect(await top(row)).toBeCloseTo(height, 0);
  }
});

for (const [width, height] of [
  [390, 844], // 質問の欄が、下に留まる
  [1280, 800], // 一覧だけを送る
] as const) {
  test(`${width}×${height} の画面で、返事を待つ間に一覧へ戻っていたら、消えても、見ているところは動かない`, async ({
    page,
    post,
  }) => {
    await page.setViewportSize({ width, height });
    for (let i = 0; i < 20; i++) await post(`続けて並ぶ記事 ${i}`, `消す本文 ${i}`);
    await page.goto("/articles?category=DevOps&author=Tanaka&year=2020");
    const row = rows(page).nth(14);
    await row.click();
    await read(page, "消す本文 5");
    const answer = deferred<void>();
    await page.route("**/api/v1/articles/*?version=*", async (route) => {
      await answer.promise;
      await route.continue();
    });
    await start(page).click();
    await choice(page, "削除する").click();
    await page.goBack();
    await expect(row).toBeFocused();
    // 消す記事が、質問の欄の後ろに隠れるまで送り、手前の記事を読む
    await results(page).hover({ position: { x: 100, y: 300 } });
    await page.mouse.wheel(0, (await top(row)) - 790);
    await expect.poll(() => top(row)).toBeCloseTo(790, -1);
    const reading = rows(page).nth(8);
    const before = await top(reading);
    answer.resolve();

    await expect(undo(page)).toBeVisible();
    await expect(rows(page)).toHaveCount(19);
    expect(await top(reading)).toBeCloseTo(before, 0);
  });
}

test("返事を待つ間に一覧へ戻って、質問を書いていたら、消えても、続けて書ける", async ({
  page,
  post,
}) => {
  await post("書いている間に消える記事", "消す本文");
  await page.goto("/articles?sort=oldest");
  await link(page, "書いている間に消える記事").click(); // 始めの記事は、閉じても、一覧の横に残る
  await read(page, "消す本文");
  const answer = deferred<void>();
  await page.route("**/api/v1/articles/*?version=*", async (route) => {
    await answer.promise;
    await route.continue();
  });
  await start(page).click();
  await choice(page, "削除する").click();
  await page.goBack();
  await expect(link(page, "書いている間に消える記事")).toBeFocused();
  await box(page).fill("Docker");
  answer.resolve();

  await expect(undo(page)).toBeVisible();
  await expect(link(page, "書いている間に消える記事")).toHaveCount(0);
  await page.keyboard.type(" Compose");
  await expect(box(page)).toHaveValue("Docker Compose");
});

test("畳んである記事の手前を消すと、見えている隣の記事から続けられる", async ({ page, post }) => {
  const q = "デプロイ中にサービスを止めたくない";
  await post("いちばん近い記事", `${q}ときに読む`);
  const path = await post("次に近い記事", "サービスを止めずにデプロイする。消す本文");
  await post("質問と関係のない記事", "玉ねぎを、あめ色になるまで炒める。");
  const conditions = { q, category: "DevOps", author: "Tanaka", year: "2020" };
  await remove(page, path + pathTo(conditions).slice(1));

  await expect(rows(page)).toHaveText(["いちばん近い記事"]);
  await expect(rows(page)).toBeFocused();
});

test("間違えて消しても、すぐに元に戻せる。一覧の同じところに戻り、続けて読める", async ({
  page,
  post,
}) => {
  const path = await post("間違えて消す記事", "戻ってくる本文");
  const list = "/articles?category=DevOps&author=Tanaka&sort=oldest";
  await page.goto(list);
  const order = () => rows(page).evaluateAll((all) => all.map((row) => row.getAttribute("href")));
  const before = await order();
  await link(page, /^間違えて消す記事/).click();
  await read(page, "戻ってくる本文");
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(link(page, /^間違えて消す記事/)).toHaveCount(0);

  await undo(page).click();
  await expect(notice(page)).toContainText("元に戻しました");
  await expect.poll(order).toEqual(before);
  await expect(page).toHaveURL(list); // 見ているところからは、動かさない
  await link(page, "記事を開く").click();
  await expect(page).toHaveURL(path + new URL(list, page.url()).search);
  await read(page, "戻ってくる本文");
});

test("消した後に続けて記事を選んでも、Ctrl キーと Z で元に戻せる。文字を書く欄では、書いたものを戻す", async ({
  page,
  post,
}) => {
  await post("近道で戻す記事", "戻ってくる本文");
  await page.goto(pathTo({ q: "近道で戻す記事" }));
  await link(page, "近道で戻す記事").click();
  await read(page, "戻ってくる本文");
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(link(page, "近道で戻す記事")).toHaveCount(0);
  for (const at of [3, 5]) {
    const title = await rows(page).nth(at).textContent();
    await rows(page).nth(at).click();
    await expect(reader(page)).toHaveAccessibleName(title!);
  }

  await box(page).fill("書きかけ");
  await page.keyboard.press("Control+z");
  await expect(box(page)).toHaveValue("");
  await expect(undo(page)).toBeVisible();
  await reader(page).focus();
  await page.keyboard.press("Control+z");
  await expect(notice(page)).toContainText("元に戻しました");
  await expect(link(page, "近道で戻す記事")).toBeVisible();
});

test("消した後に記事を書いていても、元に戻せる。Ctrl キーと Z は、書いたものを戻すのに使う", async ({
  page,
  post,
}) => {
  await page.goto(await post("書く前に消す記事", "戻ってくる本文"));
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(undo(page)).toBeVisible();
  await link(page, "記事を書く").click();

  const title = page.getByRole("textbox", { name: "題名" });
  await title.fill("書きかけ");
  // 欄の外を押した後でも、書いたものを戻す
  await page.getByRole("heading", { name: "記事を書く", level: 1 }).click();
  await page.keyboard.press("Control+z");
  await expect(title).toHaveValue("");
  await undo(page).click();
  await expect(notice(page)).toContainText("元に戻しました");
});

test("元に戻す返事が届かなくても、戻っていれば、一覧に出る", async ({ page, post }) => {
  await post("返事のないまま戻る記事", "戻ってくる本文");
  await page.goto("/articles?sort=oldest");
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(link(page, "返事のないまま戻る記事")).toHaveCount(0);
  await page.route("**/restore", async (route) => {
    await route.fetch(); // 記事は戻っている
    await route.abort();
  });
  await undo(page).click();

  await expect(notice(page)).toContainText("元に戻せたか、分かりません");
  await expect(link(page, "返事のないまま戻る記事")).toBeVisible();
});

test("続けて押しても、確かめる前には消えない", async ({ page, post }) => {
  const path = await post("押し間違えた記事", "残る本文");
  await page.goto(path);
  await read(page, "残る本文");

  await start(page).dblclick();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(start(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(choice(page, "キャンセル")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeHidden();
  await expect(start(page)).toBeFocused();

  // 同じ場所に続けて触れた 2 回目からが「削除する」に当たっても、触れるのをやめるまでは、受け付けない
  await start(page).click();
  for (let i = 0; i < 3; i++) {
    await choice(page, "削除する").click({ force: true });
    await page.waitForTimeout(400);
  }
  await expect(choice(page, "削除する")).toBeEnabled();
  expect((await page.request.get(`/api/v1${path}`)).status()).toBe(200);
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`${width}×${height} の画面で、確かめる枠を開いたまま「戻る」を押すと、枠も閉じて、一覧の元の行から続けられる`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/articles");
    const row = rows(page).first(); // 始めの記事は、閉じても、一覧の横に残る
    const before = await top(row);
    await row.click();
    await start(page).click();
    await expect(dialog(page)).toBeVisible();
    await page.goBack();

    await expect(row).toBeFocused();
    expect(await top(row)).toBeCloseTo(before, 0);
    await expect(dialog(page)).toBeHidden();
    await rows(page).nth(1).click({ trial: true }); // 見えない枠が残っていると、押せない
  });
}

test("見えている記事の行を押し、その画面が届く前に確かめる枠を開いても、枠は閉じない", async ({
  page,
}) => {
  await page.goto("/articles");
  const row = rows(page).first();
  const title = await row.textContent();
  await start(page).evaluate(
    (start: HTMLElement, row) => {
      (row as HTMLElement).click();
      start.focus();
      start.click();
    },
    await row.elementHandle(),
  );

  await expect(page).toHaveTitle(new RegExp(title!)); // 行を押した画面が届いた
  await expect(choice(page, "キャンセル")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(start(page)).toBeFocused();
});

test("確かめる枠を開いたまま、画面を縦に持ち替えても、枠は見えている", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/articles");
  await start(page).click();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(dialog(page)).toBeInViewport({ ratio: 1 });
  await choice(page, "キャンセル").click();
  await expect(reader(page)).toBeHidden(); // 狭い画面では、選ぶまで、一覧だけを見せる
  await rows(page).first().click({ trial: true });
});

test("枠が画面に入りきらなくても、どの記事なのかから見せる", async ({ page, post }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto(await post("長い題名".repeat(50), "長い題名の本文"));
  await start(page).click();

  await expect(dialog(page).getByRole("heading")).toBeInViewport({ ratio: 1 });
  await expect(choice(page, "削除する")).not.toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(choice(page, "削除する")).toBeInViewport({ ratio: 1 });
  expect(await width(page)).toBe(320);
});

test("キーボードだけで消せる。確かめている間は、後ろの画面へ移らない", async ({ page, post }) => {
  await page.goto(await post("キーボードで消す記事", "消える本文"));
  await read(page, "消える本文");
  await reader(page).focus();
  await tabTo(page, start(page));
  await page.keyboard.press("Enter");

  await page.keyboard.press("Tab");
  await expect(choice(page, "削除する")).toBeFocused();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    const outside = page.locator("body :focus:not(dialog, dialog *)");
    await expect(outside).toHaveCount(0);
  }
  await choice(page, "削除する").focus();
  await expect(choice(page, "削除する")).toBeEnabled();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/articles");
  await expect(notice(page)).toContainText("削除しました");
  await expect(page.locator(":focus")).toHaveId("results"); // 一覧にない記事だったので、一覧の始めに移る

  await tabTo(page, undo(page), "Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(notice(page)).toContainText("元に戻しました");
  await page.keyboard.press("Tab");
  await expect(link(page, "記事を開く")).toBeFocused();
  await page.keyboard.press("Enter");
  await read(page, "消える本文");
});

test("読んだ後にほかの人が更新していたら、消さずに、最新の内容を見せる", async ({ page, post }) => {
  const rest = "\n\n続き".repeat(30); // 削除のボタンを押すときに、題名が画面の外にあるようにする
  const path = await post("更新される記事", "前の本文" + rest);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(path);
  await read(page, "前の本文");
  const others = { author: "Tanaka", category: "DevOps", published_at: "2020-01-01T09:00" };
  const data = { title: "更新された記事", content: "新しい本文" + rest, ...others, version: 1 };
  expect((await page.request.put(`/api/v1${path}`, { data })).status()).toBe(200);

  await start(page).click();
  await choice(page, "削除する").click();
  await expect(dialog(page).getByRole("alert")).toContainText("この記事が更新されています");
  await expect(choice(page, "最新の内容を確かめる")).toBeFocused();
  await page.keyboard.press("Escape");

  await expect(dialog(page)).toBeHidden();
  await read(page, "新しい本文");
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  await expect(reader(page)).toBeFocused();

  await start(page).click();
  await expect(dialog(page)).toContainText("更新された記事");
  await choice(page, "削除する").click();
  await expect(notice(page)).toContainText("削除しました");
});

test("消した記事を開いた履歴へ戻っても、前に受け取った内容を見せない", async ({ page, post }) => {
  const path = await post("履歴に残る記事", "消した本文");
  await page.goto("/articles?sort=oldest");
  await link(page, "履歴に残る記事").click();
  await read(page, "消した本文");
  await link(page, "次の記事").click();
  await expect(heading(page)).not.toHaveText("履歴に残る記事");
  await link(page, "前の記事").click();
  await read(page, "消した本文");
  // 編集する画面を開くと、サーバーで受け取った記事が、前の画面と一緒に残る
  await link(page, "編集").click();
  await link(page, "記事に戻る").click();
  await read(page, "消した本文");
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(page).toHaveURL("/articles?sort=oldest");
  await expect(link(page, "履歴に残る記事")).toHaveCount(0);

  const opened = `${path}?sort=oldest`;
  for (const url of [`${path}/edit?sort=oldest`, opened, /\/articles\/\d+\?/, opened]) {
    await page.goBack();
    await expect(page).toHaveURL(url);
    if (typeof url === "string") {
      await expect(page.getByRole("main").getByRole("alert")).toContainText("記事が見つかりません");
    }
    await expect(page.getByText("消した本文")).toHaveCount(0);
  }
  await expect(start(page)).toHaveCount(0);
  await expect(link(page, "履歴に残る記事")).toHaveCount(0);
});

test("選ばずに見ていた記事を消すと、次の記事と入れ替わる", async ({ page, post }) => {
  await post("選ばずに消す記事", "消した本文");
  await page.goto("/articles?sort=oldest");
  await expect(reader(page)).toHaveAccessibleName("選ばずに消す記事");
  await start(page).click();
  await choice(page, "削除する").click();

  await expect(notice(page)).toContainText("削除しました");
  await expect(reader(page)).not.toHaveAccessibleName("選ばずに消す記事");
  await expect(link(page, "選ばずに消す記事")).toHaveCount(0);
  await expect(reader(page)).toBeFocused();
});

test("書きかけのある記事を消しても、書いたものは残る。元に戻せば、続きを保存できる", async ({
  page,
  post,
}) => {
  const path = await post("書きかけのある記事", "消した本文");
  await page.goto(`${path}/edit`);
  const body = page.getByRole("textbox", { name: "本文" });
  await body.fill("書き足した本文");
  await link(page, "記事に戻る").click();
  await read(page, "消した本文");
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(notice(page)).toContainText("削除しました");
  await expect(link(page, "書きかけのある記事")).toHaveCount(0); // 一覧を受け取り直すまで待つ

  await page.goBack();
  await expect(page).toHaveURL(`${path}/edit`);
  const deleted = page.getByRole("region", { name: "この記事は、削除されています" });
  await expect(deleted).toBeVisible();
  await expect(body).toHaveValue("書き足した本文");

  await undo(page).click();
  await expect(deleted).toHaveCount(0);
  await expect(body).toHaveValue("書き足した本文");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page).toHaveURL(path);
  await read(page, "書き足した本文");
});

test("削除の返事が届かず、記事が残っていれば、枠を閉じても、押したボタンから続けられる", async ({
  page,
  post,
}) => {
  const path = await post("返事のないまま残る記事", "残る本文");
  await page.goto(path);
  await read(page, "残る本文");
  await page.route(`**/api/v1${path}?*`, (route) => route.abort());
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(dialog(page).getByRole("alert")).toContainText("削除できたか、分かりません");
  const asked = page.waitForResponse(`**/api/v1${path}`);
  await choice(page, "キャンセル").click();

  await (await asked).finished();
  await page.waitForLoadState("networkidle");
  await expect(start(page)).toBeFocused();
  await read(page, "残る本文");
});

test("選ばずに見ていた記事が、返事のないまま消えていたら、枠を閉じてから、消えていたと伝える", async ({
  page,
  post,
}) => {
  await post("返事のないまま消える記事", "消した本文");
  await page.goto("/articles?sort=oldest");
  await expect(reader(page)).toHaveAccessibleName("返事のないまま消える記事");
  await page.route("**/api/v1/articles/*", async (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    await route.fetch(); // 記事は消えている
    await route.abort();
  });
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(dialog(page).getByRole("alert")).toContainText("削除できたか、分かりません");
  await page.waitForLoadState("networkidle"); // 理由を読んでいる間に、枠が記事と一緒になくならない
  await choice(page, "キャンセル").click();

  await expect(notice(page)).toContainText("すでに削除されています");
  await expect(link(page, "返事のないまま消える記事")).toHaveCount(0);
  await expect(reader(page)).not.toHaveAccessibleName("返事のないまま消える記事");
  await expect(reader(page)).toBeFocused();
  // キャンセルを押したので、残っていると思っている。そのまま続けられるようにする
  await undo(page).click();
  await expect(link(page, "返事のないまま消える記事")).toBeVisible();
});

test("返事のないまま「戻る」で閉じた記事が消えていたら、そう伝える。元に戻せば、また読める", async ({
  page,
  post,
}) => {
  const path = await post("返事のないまま閉じる記事", "消した本文");
  await post("手前に並ぶ記事", "残る本文"); // 一覧の始めの記事だと、閉じても、横に見えたまま残る
  await page.goto("/articles?category=DevOps&author=Tanaka&year=2020");
  const row = rows(page).filter({ hasText: "返事のないまま閉じる記事" });
  await row.click();
  await read(page, "消した本文");
  await page.route(`**/api/v1${path}?*`, async (route) => {
    await route.fetch(); // 記事は消えている
    await route.abort();
  });
  await start(page).click();
  await choice(page, "削除する").click();
  await expect(dialog(page).getByRole("alert")).toContainText("削除できたか、分かりません");
  await page.goBack();

  await expect(notice(page)).toContainText("すでに削除されています");
  await expect(row).toHaveCount(0);
  await undo(page).click();
  await row.click();
  await read(page, "消した本文");
});

test("一覧に 1 件だけの記事を、選ばずに見たまま消すと、一覧の見出しから続けられる", async ({
  page,
  post,
}) => {
  await post("ひとつだけ見つかる記事", "ひとつだけの本文");
  await page.goto("/articles?q=ひとつだけの本文&mode=keyword");
  await expect(reader(page)).toHaveAccessibleName("ひとつだけ見つかる記事");
  await start(page).click();
  await choice(page, "削除する").click();

  await expect(notice(page)).toContainText("削除しました");
  await expect(link(page, "ひとつだけ見つかる記事")).toHaveCount(0);
  await expect(overview(page)).toBeFocused();
});
