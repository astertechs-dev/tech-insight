import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ArticleFacets } from "@/lib/api/schema";
import type { Conditions } from "@/lib/conditions";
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

function renderFilters(chosen: Partial<Conditions> = {}) {
  render(<Filters facets={facets} conditions={{ sort: "newest", page: 1, ...chosen }} />);
}

const categories = () => within(screen.getByRole("list", { name: "カテゴリ" }));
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
