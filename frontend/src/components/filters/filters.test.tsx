import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { ArticleFacets } from "@/lib/api/schema";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { Filters } from "./filters";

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

afterEach(() => window.history.replaceState(null, "", "/"));

function renderFilters(chosen: Partial<Conditions> = {}) {
  const { rerender } = render(
    <Filters facets={facets} conditions={{ sort: "newest", page: 1, ...chosen }} />,
  );

  /** リンクを押し、実際の画面と同じように、変わった URL の条件で描き直す。 */
  async function choose(link: HTMLElement) {
    await userEvent.click(link);
    const params = Object.fromEntries(new URLSearchParams(window.location.search));
    rerender(<Filters facets={facets} conditions={parseConditions(params)} />);
  }
  return { choose };
}

const categories = () => within(screen.getByRole("list", { name: "カテゴリ" }));
const chosen = () => within(screen.getByRole("list", { name: "選んでいる絞り込み" }));
const link = (name: string | RegExp) => screen.getByRole("link", { name, hidden: true });

describe("Filters", () => {
  it("選択肢ごとの件数を見せ、選ぶとその条件を加える", () => {
    renderFilters({ sort: "oldest", page: 3 });

    expect(categories().getByRole("link")).toHaveTextContent("Backend1,200件");
    expect(link(/^Backend/)).toHaveAttribute("href", "/?category=Backend&sort=oldest");
    expect(link(/^Sato/)).toHaveTextContent("Sato900 件");
    expect(link(/^Sato/)).toHaveAttribute("href", "/?author=Sato&sort=oldest");
    expect(link(/^2025 年/)).toHaveTextContent("2025 年200 件");
    expect(link(/^2025 年/)).toHaveAttribute("href", "/?year=2025&sort=oldest");
    expect(screen.queryByRole("list", { name: "選んでいる絞り込み" })).not.toBeInTheDocument();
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
    expect(screen.getByRole("list", { name: "選んでいる絞り込み" })).toHaveFocus();

    await choose(chosen().getByRole("link", { name: "すべて外す" }));
    expect(window.location.search).toBe("");
    expect(screen.getByRole("group", { name: "絞り込み" })).toHaveFocus();
  });

  it("選んでいるものが 1 つだけなら、「すべて外す」は出さない", () => {
    renderFilters({ author: "Sato" });

    expect(chosen().getAllByRole("link")).toHaveLength(1);
  });

  it("選択肢がないものは出さない", () => {
    render(
      <Filters
        facets={{ categories: [], authors: [], years: [{ name: "2025", count: 0 }] }}
        conditions={{ year: 2025, sort: "newest", page: 1 }}
      />,
    );

    expect(screen.queryByRole("list", { name: "カテゴリ" })).not.toBeInTheDocument();
    expect(screen.queryByText("著者")).not.toBeInTheDocument();
    expect(screen.getByText("公開した年")).toBeVisible();
  });
});
