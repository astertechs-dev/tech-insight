import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";

describe("contrast", () => {
  /** 違うところを、「」で囲んで見せる */
  const quoted = (one: string, other: string) =>
    contrast(one, other).map((parts) =>
      parts.map(({ text, matched }) => (matched ? `「${text}」` : text)).join(""),
    );

  it.each([
    [
      "Run distributed caching first.",
      "Run local caching at first.",
      "Run 「distributed」 caching first.",
      "Run 「local」 caching 「at 」first.",
    ],
    [
      "新しい版をAPIより先に起動する",
      "新しい版をDBより後で停止する",
      "新しい版を「API」より「先に起動」する",
      "新しい版を「DB」より「後で停止」する",
    ],
    ["同じ\n2 行目", "同じ", "同じ「\n2 行目」", "同じ"],
    ["", "足した", "", "「足した」"],
  ])("%j と %j の違うところが分かる", (one, other, first, second) => {
    expect(quoted(one, other)).toEqual([first, second]);
  });
});
