import { describe, expect, it } from "vitest";
import type { TextPart } from "./api/schema";
import { forDateField, languageOf, publishedOn, splitTitle } from "./article";

const plain = (text: string): TextPart => ({ text, matched: false });
const matched = (text: string): TextPart => ({ text, matched: true });

describe("publishedOn", () => {
  it("日本時間で日付が変わっていれば、変わったあとの日付にする", () => {
    expect(publishedOn("2024-12-31T14:59:59Z")).toEqual({
      month: "2024 年 12 月",
      day: "12/31",
      date: "2024/12/31",
    });
    expect(publishedOn("2024-12-31T15:00:00Z")).toEqual({
      month: "2025 年 1 月",
      day: "1/1",
      date: "2025/1/1",
    });
  });
});

describe("forDateField", () => {
  it("日時の欄に入れる、日本時間の日時にする", () => {
    expect(forDateField(new Date("2024-12-31T15:04:59Z"))).toBe("2025-01-01T00:04");
  });
});

describe("languageOf", () => {
  it.each([
    ["Kubernetes のしくみ", "ja"],
    ["キャッシュ", "ja"],
    ["設計", "ja"],
    ["Designing GraphQL: 99.9 %", "en"],
  ])("%s は %s", (text, language) => {
    expect(languageOf(text)).toBe(language);
  });

  it("目立たせるところで区切られていても、全体で決める", () => {
    expect(languageOf([matched("Redis"), plain(" を選ぶ")])).toBe("ja");
    expect(languageOf([plain("Scaling "), matched("Redis")])).toBe("en");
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
    expect(splitTitle(title)).toEqual(expected.map((text) => [plain(text)]));
  });

  it("目立たせるところは、分けたあとも目立たせる", () => {
    const title = [plain("Scaling "), matched("Redis"), plain(": Cache with "), matched("Redis")];

    expect(splitTitle(title)).toEqual([
      [plain("Scaling "), matched("Redis")],
      [plain("Cache with "), matched("Redis")],
    ]);
  });

  it("主題と副題にまたがって一致したら、どちらも目立たせる", () => {
    const title = [plain("検索の"), matched("速さ：索引"), plain("を使わない理由")];

    expect(splitTitle(title)).toEqual([
      [plain("検索の"), matched("速さ")],
      [matched("索引"), plain("を使わない理由")],
    ]);
  });
});
