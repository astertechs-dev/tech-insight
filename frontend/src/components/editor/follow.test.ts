import { expect, it } from "vitest";
import { lineAt } from "./follow";

it.each([
  ["文章の始め", "", 0, 1],
  ["行の始め", "ab\ncd", 3, 2],
  ["行の途中", "ab\ncde\nf", 5, 2.5],
  ["空の行", "ab\n\ncd", 3, 2],
])("%sが、何行目のどこかを答える", (_, text, position, line) => {
  expect(lineAt(text, position)).toBe(line);
});

it("行の終わりは、まだその行と数える", () => {
  expect(Math.floor(lineAt("ab\ncd", 2))).toBe(1);
});
