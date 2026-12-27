import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** 読み上げソフトで読めない部分や、薄すぎる文字など、機械で見つけられる問題がないことを確かめる。 */
export async function expectAccessible(page: Page) {
  // 色の変わる途中を、薄すぎると取り違えないようにする
  await page.evaluate(() =>
    Promise.allSettled(document.getAnimations().map(({ finished }) => finished)),
  );
  // 絵の地の模様は、読ませるものではないので、薄くてもよい
  const { violations } = await new AxeBuilder({ page }).exclude("[data-ornament]").analyze();

  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
}
