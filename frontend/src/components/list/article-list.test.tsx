import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticlePage, ArticleSummary } from "@/lib/api/schema";
import { createQueryClient } from "@/lib/query-client";
import { ArticleList } from "./article-list";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => vi.stubGlobal("fetch", fetch));

function article(id: number, publishedAt = "2025-09-20T00:00:00Z"): ArticleSummary {
  return {
    id,
    title: `記事 ${id}`,
    excerpt: "",
    author: "Sato",
    category: "Backend",
    published_at: publishedAt,
  };
}

function answer(page: Partial<ArticlePage>) {
  return Response.json({ items: [], total: 0, page: 1, per_page: 20, ...page });
}

function renderList() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ArticleList conditions={{ sort: "newest", page: 1 }} />
    </QueryClientProvider>,
  );
}

describe("ArticleList", () => {
  it("公開した月ごとに、日本時間で区切って並べる", async () => {
    const items = [
      article(3, "2025-08-31T15:00:00Z"),
      article(2, "2025-08-31T14:59:59Z"),
      article(1, "2025-08-01T00:00:00Z"),
    ];
    fetch.mockResolvedValueOnce(answer({ items, total: 3 }));
    renderList();

    expect(await screen.findByText("3 件を、新しい順に並べています")).toBeVisible();
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      ...["新しい記事", "2025 年 9 月", "記事 3"],
      ...["2025 年 8 月", "記事 2", "記事 1"],
    ]);
  });

  it("記事が 1 件もなければ、そう伝える", async () => {
    fetch.mockResolvedValueOnce(answer({}));
    renderList();

    expect(await screen.findByText("記事はまだありません。")).toBeVisible();
  });
});
