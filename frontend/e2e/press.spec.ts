import { expect } from "@playwright/test";
import { cards, link, test } from "./support";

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

test("返事を待っていて押せないボタンは、押している間と違う見た目になる", async ({ page, post }) => {
  await page.goto(await post("押せない間の見た目", "本文"));
  await page.route("**/api/v1/articles/*", () => {}); // 返事をしない
  await page.getByRole("button", { name: "この記事を削除" }).click();
  const button = page.getByRole("dialog").getByRole("button", { name: /^削除/ });
  const surface = () => button.evaluate((node) => getComputedStyle(node).backgroundColor);
  await expect(button).toHaveAttribute("aria-disabled", "false"); // 開いた直後は、押せない
  const ready = await surface();

  await button.click();
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveCSS("opacity", "1");
  expect(await surface()).not.toBe(ready);
});
