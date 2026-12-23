import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** 読み上げソフトで読めない部分や、薄すぎる文字など、機械で見つけられる問題がないことを確かめる。 */
export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();

  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
}
