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
