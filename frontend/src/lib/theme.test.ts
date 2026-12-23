import { describe, expect, it } from "vitest";
import { oppositeTheme, parseTheme } from "./theme";

describe("oppositeTheme", () => {
  it.each([
    ["何も選んでいなければ、OS と反対にする", undefined, "light", "dark"],
    ["何も選んでいなければ、OS と反対にする", undefined, "dark", "light"],
    ["OS と同じに戻したら、選んでいない状態にする", "dark", "light", undefined],
    ["OS と同じに戻したら、選んでいない状態にする", "light", "dark", undefined],
    [
      "OS のほうが変わって選択と同じになっても、見えている配色の反対にする",
      "dark",
      "dark",
      "light",
    ],
  ] as const)("%s（選択 %s、OS %s）", (_, chosen, system, expected) => {
    expect(oppositeTheme(chosen, system)).toBe(expected);
  });
});

describe("parseTheme", () => {
  it.each(["light", "dark"] as const)("%s を読む", (theme) => {
    expect(parseTheme(theme)).toBe(theme);
  });

  it.each([undefined, "", "blue"])("知らない値 %j は、選んでいないとみなす", (value) => {
    expect(parseTheme(value)).toBeUndefined();
  });
});
