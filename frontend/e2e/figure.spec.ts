import { expect, type Page } from "@playwright/test";
import { expectAccessible } from "./accessibility";
import { box, heading, pathTo, reader, results, test, titles } from "./support";

const DEPLOY = "デプロイ中にサービスを止めたくない";

const figure = (page: Page) => results(page).getByRole("figure");
/** 吹き出しのリンク。図の中のリンクは、これしかない */
const tip = (page: Page) => figure(page).getByRole("link");

/** 図の中の点を、左上から測った、幅と高さに対する割合で指す。 */
async function pointIn(page: Page, across: number, down: number): Promise<[number, number]> {
  const { x, y, width, height } = (await figure(page).locator("canvas").boundingBox())!;
  return [x + width * across, y + height * down];
}

/** 図のいちばん右にある、いちばん近い記事の粒 */
const NEAREST = [0.985, 0.97] as const;

/** 薄くしていない粒がある、いちばん左といちばん右を、図の幅に対する割合で答える。 */
function vivid(page: Page): Promise<[left: number, right: number]> {
  return figure(page)
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
      const columns = [...Array(width).keys()].filter((x) =>
        [...Array(height).keys()].some((y) => data[4 * (y * width + x) + 3] === 255),
      );
      return [columns[0]! / width, columns.at(-1)! / width];
    });
}

test("質問の結果の図で、粒に重ねると題名が出て、押すと、その記事が開く", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const nearest = (await titles(page).first().textContent())!;
  await expect(tip(page)).toHaveCount(0);

  const point = await pointIn(page, ...NEAREST);
  await page.mouse.move(...point);
  await expect(tip(page)).toHaveText(nearest);
  await page.mouse.click(...point);

  await expect(heading(page)).toHaveText(nearest);
  await page.getByRole("link", { name: "閉じる" }).click();
  await expect(titles(page).first().getByRole("link")).toBeFocused();
});

test("今のページにない離れた記事も、粒から開ける", async ({ page, request }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const near = await titles(page).allTextContents();

  const point = await pointIn(page, 0.45, 0.5);
  await page.mouse.move(...point);
  await expect(tip(page)).toBeVisible();
  const title = (await tip(page).textContent())!;
  const category = (await figure(page).locator("canvas ~ div").innerText()).match(
    /AI\/ML|Backend|DevOps|Frontend/,
  )![0];
  expect(near).not.toContain(title);
  await page.mouse.click(...point);
  await expect(heading(page)).toHaveText(title);

  // 触れたところと、その記事の近さが、合っている
  const id = Number(new URL(page.url()).pathname.split("/").at(-1));
  const answers = await Promise.all(
    [1, 2].map(async (at) => {
      const params = { q: DEPLOY, category, per_page: 100, page: at };
      return (await request.get("/api/v1/search/semantic", { params })).json();
    }),
  );
  const { start, step, categories } = answers[0].distribution;
  const hit = answers
    .flatMap(({ items }) => items)
    .find(({ article }: { article: { id: number } }) => article.id === id);
  const position = (hit.similarity - start) / (step * categories[0].counts.length);
  expect(Math.abs(position - 0.45)).toBeLessThan(0.05);
});

test("近いと言える記事の粒だけが、破線の右にあって、濃い", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));

  const { x, width } = (await figure(page).locator("canvas").boundingBox())!;
  const edge = (await figure(page).getByText("ここから右が、近い記事").boundingBox())!;
  // 粒は、左の半分まで破線に掛かることがある
  const HALF = 4.5;
  await expect
    .poll(async () => (await vivid(page))[0])
    .toBeGreaterThan((edge.x - x - HALF) / width);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`題名が出ている画面に、機械で見つけられる使いにくさがない（${colorScheme}）`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(pathTo({ q: DEPLOY }));
    await page.mouse.move(...(await pointIn(page, ...NEAREST)));
    await expect(tip(page)).toBeVisible();

    await expectAccessible(page);
  });
}

test("吹き出しは、上まで移っても消えず、Esc を押すか、図から離れると消える", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const nearest = (await titles(page).first().textContent())!;
  const point = await pointIn(page, ...NEAREST);
  await page.mouse.move(...point);
  await expect(tip(page)).toHaveText(nearest);

  await page.keyboard.press("Escape");
  await expect(tip(page)).toHaveCount(0);

  await page.mouse.move(point[0] - 1, point[1]);
  await expect(tip(page)).toBeVisible();
  await page.mouse.move(point[0], point[1] + 200);
  await expect(tip(page)).toHaveCount(0);

  await page.mouse.move(...point);
  const { x, y, width, height } = (await tip(page).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 20 });
  await expect(tip(page)).toHaveText(nearest);
  await page.mouse.down();
  await page.mouse.up();
  await expect(heading(page)).toHaveText(nearest);
});

test("題名を受け取れなくても、ほかの粒へ移れば、受け取り直す", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  await expect(titles(page).first()).toBeVisible();
  await page.route("**/api/v1/search/semantic**", (route) => route.abort(), { times: 1 });
  const [x, y] = await pointIn(page, ...NEAREST);
  await page.mouse.move(x, y);
  await expect(figure(page)).toContainText("題名を受け取れませんでした");

  await page.mouse.move(x - 40, y);
  await expect(tip(page)).toBeVisible();
});

test("図の上を通り過ぎるだけなら、何も出さず、題名も尋ねない", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  await expect(titles(page).first()).toBeVisible();
  const asked: string[] = [];
  page.on("request", (request) => void asked.push(request.url()));

  // 一覧から、粒の多いところを横切って、図の上にある絞り込みを押しに行く
  const [x, y] = await pointIn(page, 0.35, 1.2);
  const author = page.locator("summary", { hasText: "著者" });
  const to = (await author.boundingBox())!;
  await page.mouse.move(x, y);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 25 });
  await expect(tip(page)).toHaveCount(0);
  await page.mouse.down();
  await page.mouse.up();
  await expect(author.locator("..")).toHaveAttribute("open");
  expect(asked.filter((url) => url.includes("/search/"))).toEqual([]);
});

test("絞り込みの一覧を開いたまま図に触れても、一覧が手前に残り、選べる", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const author = page.locator("details", { hasText: "著者" });
  await author.locator("summary").click();
  await page.mouse.move(...(await pointIn(page, ...NEAREST)));
  await expect(tip(page)).toBeVisible();

  // `click()` は、覆われていると画面を送って押し直すので、見えているところをそのまま押す
  const { x, y, width, height } = (await author.getByRole("link").nth(2).boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  await expect(page).toHaveURL(/author=/);
});

test("止まる前に押しても、前に止まった粒ではなく、押した山に絞り込む", async ({ page }) => {
  await page.goto("/");
  await page.mouse.move(...(await pointIn(page, 0.12, 0.9)));
  await expect(tip(page)).toHaveText("AI/ML");
  await page.mouse.click(...(await pointIn(page, 0.88, 0.9)));
  await expect(page).toHaveURL(pathTo({ category: "Frontend" }));
});

test("はじめの画面の図で、山に重ねるとカテゴリと件数が出て、押すと絞り込む", async ({ page }) => {
  await page.goto("/");
  await expect.poll(async () => (await vivid(page))[1]).toBeGreaterThan(0.9);
  const point = await pointIn(page, 0.3, 0.9);
  await page.mouse.move(...point);
  await expect(tip(page)).toHaveText("Backend");
  await expect(figure(page)).toContainText("252 件");

  // 裾の重なった 4 つの山のうち、触れた山だけが濃いまま残り、輪は、触れた裾ではなく頂上を指す
  const [left, right] = await vivid(page);
  expect(right - left).toBeLessThan(0.4);
  const canvas = (await figure(page).locator("canvas").boundingBox())!;
  const ring = (await figure(page).locator("canvas ~ span").last().boundingBox())!;
  expect((ring.x + ring.width / 2 - canvas.x) / canvas.width).toBeCloseTo((left + right) / 2, 1);

  await page.mouse.click(...point);
  await expect(page).toHaveURL(pathTo({ category: "Backend" }));
});

test("図の上にはみ出した吹き出しへも、途中で消えずに移れる", async ({ page }) => {
  await page.goto("/");
  await page.mouse.move(...(await pointIn(page, 0.12, 0.5)));
  await expect(tip(page)).toHaveText("AI/ML");

  const { x, y, width, height } = (await tip(page).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 20 });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(pathTo({ category: "AI/ML" }));
});

test("新しいタブで開くキーを押しながら粒を押すと、新しいタブで開く", async ({ page }) => {
  await page.goto(pathTo({ q: DEPLOY }));
  const point = await pointIn(page, ...NEAREST);
  await page.mouse.move(...point);
  await expect(tip(page)).toBeVisible();

  const opened = page.context().waitForEvent("page");
  await page.keyboard.down("ControlOrMeta");
  await page.mouse.click(...point);
  await page.keyboard.up("ControlOrMeta");

  await expect(heading(await opened)).toBeVisible();
  await expect(reader(page)).toHaveCount(0);
});

test.describe("指で触れる画面", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("粒に触れると題名が出て、吹き出しを押すと、その記事が開く", async ({ page }) => {
    await page.goto(pathTo({ q: DEPLOY }));
    const nearest = (await titles(page).first().textContent())!;

    await page.touchscreen.tap(...(await pointIn(page, ...NEAREST)));
    await expect(tip(page)).toHaveText(nearest);
    await expect(reader(page)).toHaveCount(0);
    await tip(page).tap();
    await expect(heading(page)).toHaveText(nearest);
  });

  test("ほかのところに触れると、吹き出しが消える", async ({ page }) => {
    await page.goto(pathTo({ q: DEPLOY }));
    for (const elsewhere of [
      () => pointIn(page, 0.985, 0.2), // 図の中の、粒のないところ
      async (): Promise<[number, number]> => {
        const { x, y } = (await box(page).boundingBox())!;
        return [x + 5, y + 5];
      },
    ]) {
      await page.touchscreen.tap(...(await pointIn(page, ...NEAREST)));
      await expect(tip(page)).toBeVisible();
      await page.touchscreen.tap(...(await elsewhere()));
      await expect(tip(page)).toHaveCount(0);
    }
  });
});
