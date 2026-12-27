import { describe, expect, it } from "vitest";
import {
  articleIn,
  askHref,
  chosenFilters,
  type Conditions,
  editHref,
  hrefWith,
  isExploring,
  isHome,
  isWhole,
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
    expect(hrefWith(initial, {})).toBe("/articles");
    expect(hrefWith(initial, { q: "Redis" })).toBe("/?q=Redis");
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

describe("askHref", () => {
  it("記事を開いたまま質問すると、記事を閉じて、答えを見せる", () => {
    const conditions: Conditions = { ...initial, category: "Backend", article: 940 };
    expect(askHref(conditions, { q: "Redis" })).toBe("/?q=Redis&category=Backend");
  });
});

describe("isHome", () => {
  it.each(["/", "/?mode=keyword"])("%s は、はじめの画面にする", (href) => {
    expect(isHome("/", open(href))).toBe(true);
  });

  it.each(["/?q=Redis", "/?category=Backend", "/?sort=oldest", "/?page=2"])(
    "%s は、一覧にする",
    (href) => expect(isHome("/", open(href))).toBe(false),
  );

  it("条件がなくても、一覧の URL なら、一覧にする", () => {
    expect(isHome("/articles", initial)).toBe(false);
  });
});

describe("editHref", () => {
  it("開いている記事を編集する画面の URL に、一覧の条件も残す", () => {
    expect(editHref({ ...initial, article: 5 })).toBe("/articles/5/edit");

    const conditions: Conditions = { ...initial, category: "DevOps", page: 2 };
    const href = editHref({ ...conditions, article: 5 });
    expect(href).toBe("/articles/5/edit?category=DevOps&page=2");
    expect(open(href)).toEqual(conditions);
  });
});

describe("記事を開いている URL", () => {
  const conditions: Conditions = { ...initial, category: "Backend", sort: "oldest", page: 3 };

  it("記事を開いても閉じても、並べる条件とページを変えない", () => {
    const opened = hrefWith(conditions, { article: 940 });
    expect(opened).toBe("/articles/940?category=Backend&sort=oldest&page=3");

    const closed = hrefWith({ ...conditions, article: 940 }, { article: undefined });
    expect(closed).toBe("/articles?category=Backend&sort=oldest&page=3");
  });

  it("記事を開いたまま条件を変えると、記事は残し、一覧だけを最初のページに戻す", () => {
    expect(hrefWith({ ...conditions, article: 940 }, { category: undefined })).toBe(
      "/articles/940?sort=oldest",
    );
  });

  it("URL から、開いている記事の番号を読む", () => {
    expect(articleIn("/articles/940")).toBe(940);
    expect(articleIn("/articles/999999999999999")).toBe(999_999_999_999_999);
  });

  it.each([
    ...[null, "/", "/articles", "/articles/", "/articles/0", "/articles/-1", "/articles/01"],
    ...["/articles/1.5", "/articles/abc", "/articles/1/edit", "/articles/1000000000000000"],
  ])("%s は、記事の URL として扱わない", (pathname) => {
    expect(articleIn(pathname)).toBeUndefined();
  });
});

describe("isExploring", () => {
  it.each(["/", "/articles", "/articles/12"])("%s は、記事を探して読む画面", (path) => {
    expect(isExploring(path)).toBe(true);
  });

  it.each(["/articles/new", "/articles/12/edit", "/articles/0"])("%s は、ほかの画面", (path) => {
    expect(isExploring(path)).toBe(false);
  });
});

describe("isWhole", () => {
  it.each(["/", "/?sort=oldest&page=2", "/?mode=keyword"])(
    "%s は、すべての記事を見渡す",
    (href) => {
      expect(isWhole(open(href))).toBe(true);
    },
  );

  it.each(["/?q=%E9%81%85%E3%81%84", "/?category=Backend", "/?author=Sato", "/?year=2025"])(
    "%s は、一部の記事を見せる",
    (href) => {
      expect(isWhole(open(href))).toBe(false);
    },
  );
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

    expect(hrefWith(conditions, NO_FILTERS)).toBe("/articles?sort=oldest");
  });
});
