import { expect, test } from "@playwright/test";
import { untilAlive } from "./support";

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

  // OS が暗い配色でも、明るい配色を選べば、太陽の側に戻る
  await toggle.click();
  expect(await background()).toBe(light);
  await expect.poll(knob).toBe(left);
});

test("動きを減らす設定なら、つまみは動かさずに切り替える", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "明るい配色と暗い配色を切り替える" });
  await untilAlive(toggle);

  const moving = await toggle.evaluate((button: HTMLElement) => {
    button.click();
    return button.querySelector("[data-knob]")!.getAnimations().length;
  });
  expect(moving).toBe(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
