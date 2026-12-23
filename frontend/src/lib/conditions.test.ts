import { describe, expect, it } from "vitest";
import { type Conditions, parseConditions, toHref } from "./conditions";

const initial: Conditions = { sort: "newest", page: 1 };

describe("parseConditions", () => {
  it("指定がなければ、新しい順の 1 ページ目にする", () => {
    expect(parseConditions({})).toEqual(initial);
  });

  it.each(["0", "-1", "1.5", "abc", "", "100001"])(
    "ページの番号として読めない %j は、指定がないものとして扱う",
    (page) => {
      expect(parseConditions({ page, sort: "popular" })).toEqual(initial);
    },
  );

  it("同じ名前が並んでいたら、サーバーでもブラウザーでも、最後の値を使う", () => {
    const inServer = { page: ["2", "3"] };
    const inBrowser = Object.fromEntries(new URLSearchParams("page=2&page=3"));

    expect(parseConditions(inServer)).toEqual({ ...initial, page: 3 });
    expect(parseConditions(inBrowser)).toEqual({ ...initial, page: 3 });
  });
});

describe("toHref", () => {
  it("はじめから決まっている値は、URL に書かない", () => {
    expect(toHref(initial)).toBe("/");
  });

  it.each<Conditions>([
    { sort: "oldest", page: 1 },
    { sort: "newest", page: 2 },
    { sort: "oldest", page: 50 },
  ])("URL にした条件 %j を読むと、元に戻る", (conditions) => {
    const { searchParams } = new URL(toHref(conditions), "http://localhost");

    expect(parseConditions(Object.fromEntries(searchParams))).toEqual(conditions);
  });
});
