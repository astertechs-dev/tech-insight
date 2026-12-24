import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArticleFacets } from "@/lib/api/schema";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { CategoryStrip } from "./category-strip";
import { FilterBar } from "./filter-bar";

const facets: ArticleFacets = {
  categories: [
    { name: "AI/ML", count: 0 },
    { name: "Backend", count: 1200 },
  ],
  authors: [
    { name: "Ito", count: 300 },
    { name: "Sato", count: 900 },
  ],
  years: [
    { name: "2024", count: 1000 },
    { name: "2025", count: 200 },
  ],
};

const onChoose = vi.fn<() => void>();

afterEach(() => {
  window.history.replaceState(null, "", "/");
  onChoose.mockClear();
});

/** 絞り込みに使う部品を、まとめて描く。 */
function filters(facets: ArticleFacets, conditions: Conditions) {
  return (
    <>
      <CategoryStrip categories={facets.categories} conditions={conditions} onChoose={onChoose} />
      <FilterBar
        facets={facets}
        conditions={conditions}
        withCategories={false}
        onChoose={onChoose}
      />
    </>
  );
}

function renderFilters(chosen: Partial<Conditions> = {}, shown = facets) {
  const { rerender } = renderInApp(filters(shown, { ...parseConditions({}), ...chosen }));

  /** 変わった URL の条件と、新しく受け取った件数で描き直す。 */
  function redraw(shown = facets) {
    const params = Object.fromEntries(new URLSearchParams(window.location.search));
    rerender(filters(shown, parseConditions(params)));
  }

  /** リンクを押し、実際の画面と同じように描き直す。 */
  async function choose(link: HTMLElement, shown = facets) {
    await userEvent.click(link);
    redraw(shown);
  }
  return { choose, redraw };
}

const categories = () => within(screen.getByRole("group", { name: "カテゴリ" }));
const chosenGroup = () => screen.getByRole("group", { name: "選んでいる絞り込み" });
const chosen = () => within(chosenGroup());
const link = (name: string | RegExp) => screen.getByRole("link", { name, hidden: true });

describe("絞り込み", () => {
  it("選択肢ごとの件数を見せ、選ぶとその条件を加える", () => {
    renderFilters({ sort: "oldest", page: 3 });

    expect(categories().getByRole("link")).toHaveTextContent("Backend1,200件");
    expect(link(/^Backend/)).toHaveAttribute("href", "/?category=Backend&sort=oldest");
    expect(link(/^Sato/)).toHaveTextContent("Sato900 件");
    expect(link(/^Sato/)).toHaveAttribute("href", "/?author=Sato&sort=oldest");
    expect(link(/^2025 年/)).toHaveTextContent("2025 年200 件");
    expect(link(/^2025 年/)).toHaveAttribute("href", "/?year=2025&sort=oldest");
    expect(screen.queryByRole("group", { name: "選んでいる絞り込み" })).not.toBeInTheDocument();
  });

  it("カテゴリを選んだら、知らせる", async () => {
    const { choose } = renderFilters();

    await choose(categories().getByRole("link", { name: /^Backend/ }));

    expect(window.location.search).toBe("?category=Backend");
    expect(onChoose).toHaveBeenCalledOnce();
  });

  it("公開した年は、新しい順に並べる", () => {
    renderFilters();

    const years = screen.getAllByRole("link", { name: /^\d+ 年/, hidden: true });
    expect(years.map((year) => year.textContent)).toEqual(["2025 年200 件", "2024 年1,000 件"]);
  });

  it("選んであるものは、もう一度選ぶと外れる", () => {
    renderFilters({ category: "Backend", author: "Sato", year: 2025 });

    const current = screen.getAllByRole("link", { current: true, hidden: true });
    expect(current.map((link) => link.getAttribute("href"))).toEqual([
      "/?author=Sato&year=2025",
      "/?category=Backend&year=2025",
      "/?category=Backend&author=Sato",
    ]);
  });

  it("0 件になるカテゴリは選べない。選んであれば外せる", async () => {
    renderFilters();
    expect(categories().queryByRole("link", { name: /AI\/ML/ })).not.toBeInTheDocument();

    renderFilters({ category: "AI/ML" });
    expect(screen.getByRole("link", { name: /^AI\/ML/, current: true })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("選んでいるものを並べ、1 つずつでも、まとめてでも外せる", async () => {
    const { choose } = renderFilters({ category: "Backend", author: "Sato", year: 2025 });
    expect(
      chosen()
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label")),
    ).toEqual([...["Backend を外す", "Sato を外す", "2025 年 を外す"], null]);

    await choose(chosen().getByRole("link", { name: "Sato を外す" }));
    expect(window.location.search).toBe("?category=Backend&year=2025");
    expect(chosenGroup()).toHaveFocus();

    await choose(chosen().getByRole("link", { name: "すべて外す" }));
    expect(window.location.search).toBe("");
    expect(screen.getByRole("group", { name: "絞り込み" })).toHaveFocus();
  });

  it("選んでいるものが 1 つだけなら、「すべて外す」は出さない", () => {
    renderFilters({ author: "Sato" });

    expect(chosen().getAllByRole("link")).toHaveLength(1);
  });

  describe("操作していたものが消えたら、現在地を近くに残す", () => {
    it("外したカテゴリが、0 件で選べなくなったとき", async () => {
      const { choose } = renderFilters({ category: "AI/ML" });

      await choose(categories().getByRole("link", { name: /^AI\/ML/ }));

      expect(categories().queryByRole("link", { name: /^AI\/ML/ })).not.toBeInTheDocument();
      expect(screen.getByRole("group", { name: "カテゴリ" })).toHaveFocus();
    });

    it("外した著者が 0 件で、著者の一覧ごとなくなったとき", async () => {
      const { choose } = renderFilters(
        { author: "Sato" },
        { ...facets, authors: [{ name: "Sato", count: 0 }] },
      );
      await userEvent.click(screen.getByText("著者"));

      await choose(link(/^Sato.*件$/), { ...facets, authors: [] });

      expect(screen.queryByText("著者")).not.toBeInTheDocument();
      expect(screen.getByRole("group", { name: "絞り込み" })).toHaveFocus();
    });

    it("「戻る」で選んでいるものが 1 つに減り、「すべて外す」がなくなったとき", () => {
      const { redraw } = renderFilters({ category: "Backend", author: "Sato" });
      link("すべて外す").focus();

      window.history.replaceState(null, "", "/?category=Backend");
      redraw();

      expect(screen.queryByRole("link", { name: "すべて外す" })).not.toBeInTheDocument();
      expect(chosenGroup()).toHaveFocus();
    });
  });

  it("選択肢がないものは出さない", () => {
    renderFilters(
      { year: 2025 },
      { categories: [], authors: [], years: [{ name: "2025", count: 0 }] },
    );

    expect(screen.queryByRole("group", { name: "カテゴリ" })).not.toBeInTheDocument();
    expect(screen.queryByText("著者")).not.toBeInTheDocument();
    expect(screen.getByText("公開した年")).toBeVisible();
  });
});

describe("探した結果の絞り込み", () => {
  function renderBar(chosen: Partial<Conditions> = {}, shown = facets) {
    const bar = (conditions: Conditions) => (
      <FilterBar facets={shown} conditions={conditions} withCategories onChoose={onChoose} />
    );
    const { rerender } = renderInApp(bar({ ...parseConditions({}), ...chosen }));
    return {
      redraw: () =>
        rerender(
          bar(parseConditions(Object.fromEntries(new URLSearchParams(window.location.search)))),
        ),
    };
  }

  it("カテゴリも一緒に並べ、選んだものは、その場で外せる", async () => {
    const { redraw } = renderBar({ author: "Sato" });
    expect(categories().getByRole("link")).toHaveTextContent("Backend1,200件"); // 0 件は選べない

    await userEvent.click(categories().getByRole("link"));
    expect(window.location.search).toBe("?category=Backend&author=Sato");
    expect(onChoose).toHaveBeenCalledOnce();

    redraw();
    expect(categories().getByRole("link", { current: true })).toHaveAttribute(
      "href",
      "/?author=Sato",
    );
    expect(
      chosen()
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Sato", "すべて外す"]);
  });

  it("カテゴリだけを選んでいれば、選んでいるものを、ほかには並べない", () => {
    renderBar({ category: "Backend" });

    expect(categories().getByRole("link", { current: true })).toBeVisible();
    expect(screen.queryByRole("group", { name: "選んでいる絞り込み" })).not.toBeInTheDocument();
  });

  it("どのカテゴリも 0 件なら、並べない。ただし、選んであるカテゴリは、外せるように残す", () => {
    const none = { ...facets, categories: facets.categories.map((c) => ({ ...c, count: 0 })) };
    renderBar({}, none);
    expect(screen.queryByRole("group", { name: "カテゴリ" })).not.toBeInTheDocument();

    cleanup();
    renderBar({ category: "Backend" }, none);
    expect(categories().getByRole("link", { name: /^Backend/ })).toHaveAttribute("href", "/");
  });

  it("図の粒の色の説明を兼ねるときは、どのカテゴリも 0 件でも並べる", () => {
    const none = facets.categories.map((category) => ({ ...category, count: 0 }));
    renderInApp(
      <FilterBar
        facets={{ ...facets, categories: none }}
        conditions={parseConditions({ q: "止めたくない" })}
        withCategories
        legend
        onChoose={onChoose}
      />,
    );

    expect(categories().queryByRole("link")).not.toBeInTheDocument(); // 選べるものはない
    for (const { name } of none) expect(categories().getByText(name)).toBeInTheDocument();
  });

  it("並べるカテゴリにない名前で絞り込んでいても、外せる", () => {
    renderBar({ category: "Mobile" });

    expect(chosen().getByRole("link", { name: "Mobile を外す" })).toHaveAttribute("href", "/");
  });

  it("外したカテゴリが、0 件で選べなくなっても、現在地を近くに残す", async () => {
    const { redraw } = renderBar({ category: "AI/ML" });
    await userEvent.click(categories().getByRole("link", { name: /^AI\/ML/ }));
    redraw();

    expect(categories().queryByRole("link", { name: /^AI\/ML/ })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "絞り込み" })).toHaveFocus();
  });
});
