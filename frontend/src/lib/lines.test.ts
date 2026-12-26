import { expect, it } from "vitest";
import { positionAfter } from "./lines";

const BEFORE = "あいう\n\nかきく\n\nさしす";

it.each([
  ["上に行が足された", "前置き\n\nあいう\n\nかきく\n\nさしす", "前置き\n\nあいう\n\nかき"],
  ["上の行が短くなった", "あ\n\nかきく\n\nさしす", "あ\n\nかき"],
  ["上の行が消された", "かきく\n\nさしす", "かき"],
  ["下が変わった", "あいう\n\nかきく\n\nさしすせそ\n\nたちつ", "あいう\n\nかき"],
  ["上も下も変わった", "あ\n\nかきく\n\nさ", "あ\n\nかき"],
  ["その行が短くなった", "あいう\n\nか\n\nさしす", "あいう\n\nか"],
  ["その行が消された", "あいう\n\nさしす", "あいう\n\nさし"],
  ["すべて消された", "", ""],
])("%s文章でも、書いていたところを答える", (_, after, above) => {
  expect(after.slice(0, positionAfter(BEFORE, after, "あいう\n\nかき".length))).toBe(above);
});
