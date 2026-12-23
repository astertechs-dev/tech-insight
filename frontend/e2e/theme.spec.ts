import { expect, test } from "@playwright/test";

test.use({ colorScheme: "light" });

test("選んだ配色は開き直しても残り、元に戻すと OS の設定に合わせる", async ({ page }) => {
  const background = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const toggle = page.getByRole("button", { name: "明るい配色と暗い配色を切り替える" });

  await page.goto("/");
  const light = await background();
  await toggle.click();
  const dark = await background();
  expect(dark).not.toBe(light);

  await page.reload();
  expect(await background()).toBe(dark);

  await toggle.click();
  expect(await background()).toBe(light);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background()).toBe(dark);
});
