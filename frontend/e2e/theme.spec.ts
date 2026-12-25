import { expect, test } from "@playwright/test";

test.use({ colorScheme: "light" });

test("選んだ配色は開き直しても残り、元に戻すと OS の設定に合わせる", async ({ page }) => {
  const background = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const toggle = page.getByRole("button", { name: "明るい配色と暗い配色を切り替える" });

  const knob = async () => (await toggle.locator("[data-knob]").boundingBox())!.x;

  await page.goto("/");
  const left = await knob();
  const light = await background();
  await toggle.click();
  const dark = await background();
  await expect.poll(knob).toBeGreaterThan(left + 20);
  expect(dark).not.toBe(light);

  await page.reload();
  expect(await background()).toBe(dark);
  expect(await knob()).toBeGreaterThan(left + 20);

  await toggle.click();
  expect(await background()).toBe(light);
  await expect.poll(knob).toBe(left);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background()).toBe(dark);
  await expect.poll(knob).toBeGreaterThan(left + 20);
});
