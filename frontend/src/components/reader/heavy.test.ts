import { expect, test } from "vitest";
import { isHeavy } from "./heavy";

test("1 万字を超える本文は、サーバーでは組み立てない", () => {
  expect(isHeavy("字".repeat(10_000))).toBe(false);
  expect(isHeavy("字".repeat(10_001))).toBe(true);
});

test.each([">", "> ", "- ", "* ", "+ ", "1. ", "10) ", "- > ", "[^1]: ", "*", "__", "!["])(
  "%j の入れ子がとても深い本文は、サーバーでは組み立てない",
  (mark) => {
    expect(isHeavy(`前書き\n  ${mark.repeat(101)}本文`)).toBe(true);
    expect(isHeavy(`前書き\n  ${mark.repeat(20)}本文`)).toBe(false);
  },
);

test("長い区切り線や、行の多い箇条書きだけなら、サーバーで組み立てる", () => {
  expect(isHeavy(`${"-".repeat(200)}\n${"=".repeat(200)}`)).toBe(false);
  expect(isHeavy("- 手順\n".repeat(1_000))).toBe(false);
  expect(isHeavy(`|${" --- |".repeat(200)}`)).toBe(false);
});
