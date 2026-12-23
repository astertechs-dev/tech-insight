import { describe, expect, it } from "vitest";
import {
  chosenFilters,
  type Conditions,
  hrefWith,
  NO_FILTERS,
  parseConditions,
} from "./conditions";

const initial: Conditions = { mode: "semantic", sort: "newest", page: 1 };

/** URL を開いたときと同じように、条件を読む。 */
function open(href: string): Conditions {
  return parseConditions(Object.fromEntries(new URL(href, "http://localhost").searchParams));
}

describe("parseConditions", () => {
  it("指定がなければ、絞り込まずに、新しい順の 1 ページ目にする", () => {
    expect(parseConditions({})).toEqual(initial);
  });

  it.each([
    ...["0", "-1", "1.5", "abc", "", "100001"].map((page) => ({ page })),
    ...["1969", "2100", "2025.5", "今年", ""].map((year) => ({ year })),
    ...["", " ", "a\0", "長".repeat(51)].map((category) => ({ category })),
    ...["", "\u3000", "a\0", "長".repeat(101)].map((author) => ({ author })),
    ...["", " ", "a\0", "長".repeat(201)].map((q) => ({ q })),
    { mode: "vector" },
    { sort: "popular" },
  ])("API が受け付けない %j は、指定がないものとして扱う", (params) => {
    expect(parseConditions(params)).toEqual(initial);
  });

  it("API と同じように、名前の前後の空白を除く", () => {
    expect(open("/?category=%20Backend&author=Sato%20")).toEqual({
      ...initial,
      ...{ category: "Backend", author: "Sato" },
    });
  });

  it("同じ名前が並んでいたら、サーバーでもブラウザーでも、最後の値を使う", () => {
    const inServer = { page: ["2", "3"] };
    const inBrowser = Object.fromEntries(new URLSearchParams("page=2&page=3"));

    expect(parseConditions(inServer)).toEqual({ ...initial, page: 3 });
    expect(parseConditions(inBrowser)).toEqual({ ...initial, page: 3 });
  });
});

describe("hrefWith", () => {
  it("はじめから決まっている値は、URL に書かない", () => {
    expect(hrefWith(initial, {})).toBe("/");
  });

  it.each<Partial<Conditions>>([
    { q: "C# & .NET で、100% 動く?" },
    { q: "長".repeat(200), category: "Backend", author: "Sato", year: 2025, page: 2 },
    { q: "zero-downtime AWS", mode: "keyword", category: "DevOps", page: 2 },
    { mode: "keyword" },
    { sort: "oldest" },
    { page: 100_000 },
    { category: "AI/ML" },
    { category: "𠮷".repeat(50) },
    { author: "佐藤 & 鈴木" },
    { author: "長".repeat(100) },
    { year: 1970 },
    { year: 2099 },
    { category: "Backend", author: "Sato", year: 2025, sort: "oldest", page: 2 },
  ])("URL にした条件 %j を読むと、元に戻る", (conditions) => {
    expect(open(hrefWith(initial, conditions))).toEqual({ ...initial, ...conditions });
  });

  it("条件を変えると、ほかの条件は残したまま、最初のページに戻る", () => {
    const conditions: Conditions = { ...initial, category: "Backend", sort: "oldest", page: 3 };

    expect(open(hrefWith(conditions, { author: "Sato" }))).toEqual({
      ...{ ...conditions, author: "Sato" },
      ...{ page: 1 },
    });
  });

  it("探すと、絞り込みは残し、使わない並べ替えの指定は書かない", () => {
    const conditions: Conditions = { ...initial, category: "Backend", sort: "oldest", page: 3 };

    expect(open(hrefWith(conditions, { q: "検索が遅い" }))).toEqual({
      ...initial,
      ...{ q: "検索が遅い", category: "Backend" },
    });
  });
});

describe("chosenFilters", () => {
  it("選んでいる絞り込みだけを、画面に出す名前を付けて答える", () => {
    expect(chosenFilters(initial)).toEqual([]);
    expect(chosenFilters({ ...initial, category: "Backend", year: 2025 })).toEqual([
      { filter: "category", name: "Backend" },
      { filter: "year", name: "2025 年" },
    ]);
  });

  it("まとめて外すと、1 つも残らず、並び順はそのままになる", () => {
    const conditions: Conditions = {
      ...{ ...initial, category: "Backend", author: "Sato", year: 2025 },
      ...{ sort: "oldest", page: 2 },
    };

    expect(hrefWith(conditions, NO_FILTERS)).toBe("/?sort=oldest");
  });
});
