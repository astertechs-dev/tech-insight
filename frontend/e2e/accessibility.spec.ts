import { test } from "@playwright/test";
import { expectAccessible } from "./accessibility";

const PAGES = [
  ["最初の画面", "/"],
  ["ない URL を開いた画面", "/nothing"],
] as const;

for (const [scheme, colorScheme] of [
  ["明るい配色", "light"],
  ["暗い配色", "dark"],
] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme });

    for (const [name, path] of PAGES) {
      test(`${name}に、機械で見つけられる使いにくさがない`, async ({ page }) => {
        await page.goto(path);
        await expectAccessible(page);
      });
    }
  });
}
