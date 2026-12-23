import { expect, test } from "vitest";
import { isHeavy } from "./heavy";

test("1 万字を超える本文は、サーバーでは組み立てない", () => {
  expect(isHeavy("字".repeat(10_000))).toBe(false);
  expect(isHeavy("字".repeat(10_001))).toBe(true);
});

test.each([">", "> ", "- ", "* ", "+ ", "1. ", "10) ", "- > ", "[^1]: ", "*", "__", "![", "![図"])(
  "%j の入れ子がとても深い本文は、サーバーでは組み立てない",
  (mark) => {
    expect(isHeavy(`前書き\n  ${mark.repeat(101)}本文`)).toBe(true);
    expect(isHeavy(`前書き\n  ${mark.repeat(20)}本文`)).toBe(false);
  },
);

test.each(["\t", "  "])(
  "何行かに分けて、%j の字下げで深くした箇条書きも、組み立てない",
  (indent) => {
    const nested = (levels: number) =>
      [0, 1, 2]
        .map((line) => indent.repeat(line * levels) + "- ".repeat(levels) + "手順")
        .join("\n");

    expect(isHeavy(nested(60))).toBe(true);
    expect(isHeavy(nested(10))).toBe(false);
  },
);

test("長い区切り線や、行の多い箇条書きだけなら、サーバーで組み立てる", () => {
  expect(isHeavy(`${"-".repeat(200)}\n${"=".repeat(200)}`)).toBe(false);
  expect(isHeavy("- 手順\n".repeat(1_000))).toBe(false);
  expect(isHeavy(`|${" --- |".repeat(200)}`)).toBe(false);
});
