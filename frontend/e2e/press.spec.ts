import { expect } from "@playwright/test";
import { deferred } from "@/test/deferred";
import { cards, link, test, untilAlive } from "./support";

test("押している間は、押しているものが薄くなる", async ({ page }) => {
  await page.goto("/");
  for (const target of [
    page.getByRole("button", { name: "探す" }),
    link(page, "記事を書く"),
    page.getByRole("radio", { name: "キーワード" }).locator("+ span"),
    cards(page).first(),
  ]) {
    await expect(target).toHaveCSS("opacity", "1");
    await target.hover({ force: true }); // ラジオボタンは、名前の上に、透明にして重ねてある
    await page.mouse.down();
    await expect(target).toHaveCSS("opacity", "0.6");
    await page.mouse.move(0, 0); // ほかのところで離すと、押したことにならない
    await page.mouse.up();
  }
  await expect(page).toHaveURL("/");
});

test("押したリンクの先が開くまでに時間がかかったら、待っていることを伝える", async ({ page }) => {
  const arrival = deferred<void>();
  await page.route("**/articles/new?_rsc=*", async (route) => {
    await arrival.promise;
    await route.continue();
  });
  await page.goto("/");
  await untilAlive(link(page, "記事を書く"));
  await link(page, "記事を書く").click();

  const waiting = page.getByText("画面を開いています…");
  await expect(waiting).toBeInViewport({ ratio: 1 });
  await expect(link(page, "記事を書く")).toBeVisible(); // 名前は変わらない
  arrival.resolve();
  await expect(page).toHaveURL("/articles/new");
  await expect(waiting).toHaveCount(0);
});

for (const [screen, forcedColors, property] of [
  ["いつもの画面", null, "background-color"],
  ["高コントラストの画面", "active", "color"],
] as const) {
  test(`返事を待っていて押せないボタンは、押せるときとも、押している間とも違う見た目になる: ${screen}`, async ({
    page,
    post,
  }) => {
    await page.emulateMedia({ forcedColors });
    await page.goto(await post("押せない間の見た目", "本文"));
    await page.route("**/api/v1/articles/*", () => {}); // 返事をしない
    await page.getByRole("button", { name: "この記事を削除" }).click();
    const button = page.getByRole("dialog").getByRole("button", { name: /^削除/ });
    await expect(button).toHaveAttribute("aria-disabled", "false"); // 開いた直後は、押せない
    const ready = await button.evaluate(
      (node, property) => getComputedStyle(node).getPropertyValue(property),
      property,
    );

    await button.click();
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toHaveCSS("opacity", "1");
    await expect(button).not.toHaveCSS(property, ready);
  });
}
