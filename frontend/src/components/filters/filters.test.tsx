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
  authors: [],
  years: [],
};

function renderFilters(chosen: Partial<Conditions> = {}) {
  render(<Filters facets={facets} conditions={{ sort: "newest", page: 1, ...chosen }} />);
}

const categories = () => within(screen.getByRole("list", { name: "カテゴリ" }));

describe("Filters", () => {
  it("選択肢ごとの件数を見せ、選ぶとその条件を加える", () => {
    renderFilters({ sort: "oldest", page: 3 });

    expect(categories().getByRole("link")).toHaveTextContent("Backend1,200件");
    expect(categories().getByRole("link")).toHaveAttribute(
      "href",
      "/?category=Backend&sort=oldest",
    );
  });

  it("選んであるものは、もう一度選ぶと外れる", () => {
    renderFilters({ category: "Backend", author: "Sato" });

    expect(screen.getByRole("link", { current: true })).toHaveAttribute("href", "/?author=Sato");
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
      <Filters facets={{ ...facets, categories: [] }} conditions={{ sort: "newest", page: 1 }} />,
    );

    expect(screen.queryByRole("list", { name: "カテゴリ" })).not.toBeInTheDocument();
  });
});
