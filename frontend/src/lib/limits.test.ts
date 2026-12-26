import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QUESTION_MAX_LENGTH } from "./conditions";
import { MAX_LENGTHS, tooLong } from "./limits";

type Named = { name: string; schema: { maxLength?: number } };

/** API の仕様書。`make check` が、実装と同じであることを確かめている */
const api = JSON.parse(
  readFileSync(new URL("../../../docs/openapi.json", import.meta.url), "utf8"),
);

describe("書ける長さ", () => {
  it.each(["ArticleInput", "ArticleUpdate"])("記事の項目は、API の %s と同じにする", (schema) => {
    const properties = Object.entries<{ maxLength?: number }>(
      api.components.schemas[schema].properties,
    );
    const limits = properties.flatMap(([field, { maxLength }]) =>
      // カテゴリは、登録されているものから選ぶので、長すぎることがない
      maxLength && field !== "category" ? [[field, maxLength]] : [],
    );
    expect(MAX_LENGTHS).toEqual(Object.fromEntries(limits));
  });

  it.each(["semantic", "keyword"])("質問は、API の %s の検索と同じにする", (method) => {
    const { parameters } = api.paths[`/api/v1/search/${method}`].get;
    const q = (parameters as Named[]).find(({ name }) => name === "q");
    expect(q?.schema.maxLength).toBe(QUESTION_MAX_LENGTH);
  });
});

describe("tooLong", () => {
  it("書ける長さを超えたら、今の長さと一緒に伝える", () => {
    expect(tooLong("author", "a".repeat(100))).toBeUndefined();
    expect(tooLong("author", "a".repeat(101))).toBe(
      "100 文字以内で入力してください。今は 101 文字です。",
    );
    expect(tooLong("content", "a".repeat(100_001))).toBe(
      "100,000 文字以内で入力してください。今は 100,001 文字です。",
    );
  });

  it("API と同じように、絵文字は 1 文字と数え、本文のほかは、前後の空白を数えない", () => {
    expect(tooLong("title", ` ${"🐘".repeat(200)}\u3000`)).toBeUndefined();
    expect(tooLong("content", ` ${"🐘".repeat(100_000)}`)).toBeDefined();
  });

  it("長さの決まりがない項目は、いつもよい", () => {
    expect(tooLong("published_at", undefined)).toBeUndefined();
    expect(tooLong("category", "a".repeat(300))).toBeUndefined();
  });
});
