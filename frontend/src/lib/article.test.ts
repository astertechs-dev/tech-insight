import { describe, expect, it } from "vitest";
import { publishedOn, splitTitle } from "./article";

describe("publishedOn", () => {
  it("日本時間で日付が変わっていれば、変わったあとの月と日にする", () => {
    expect(publishedOn("2025-08-31T14:59:59Z")).toEqual({ month: "2025 年 8 月", day: "8/31" });
    expect(publishedOn("2025-08-31T15:00:00Z")).toEqual({ month: "2025 年 9 月", day: "9/1" });
  });
});

describe("splitTitle", () => {
  it.each([
    ["Designing GraphQL: Distributed caching", ["Designing GraphQL", "Distributed caching"]],
    ["検索の速さ：索引を使わない理由", ["検索の速さ", "索引を使わない理由"]],
    ["A: B: C", ["A", "B: C"]],
    ["副題のない題名", ["副題のない題名"]],
    ["毎朝 9:00 に動く処理", ["毎朝 9:00 に動く処理"]],
    ["std::vector の速さ: 測り方", ["std::vector の速さ", "測り方"]],
    ["終わりのコロン:", ["終わりのコロン:"]],
    [": 始まりのコロン", [": 始まりのコロン"]],
  ])("%s", (title, expected) => {
    expect(splitTitle(title)).toEqual(expected);
  });
});
