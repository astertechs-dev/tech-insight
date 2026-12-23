import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticlePage, ArticleSummary } from "@/lib/api/schema";
import type { Conditions } from "@/lib/conditions";
import { createQueryClient } from "@/lib/query-client";
import { deferred } from "@/test/deferred";
import { ArticleList } from "./article-list";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => vi.stubGlobal("fetch", fetch));

const firstPage: Conditions = { sort: "newest", page: 1 };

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

function renderList(conditions = firstPage) {
  const client = createQueryClient();
  const list = (conditions: Conditions) => (
    <QueryClientProvider client={client}>
      <ArticleList conditions={conditions} />
    </QueryClientProvider>
  );
  const { rerender } = render(list(conditions));
  return { move: (conditions: Conditions) => rerender(list(conditions)) };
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
    expect(screen.queryByRole("navigation", { name: "ページの移動" })).not.toBeInTheDocument();
  });

  it("次のページを待つ間は今の一覧を残し、受け取れなければ理由を伝える", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const next = deferred<Response>();
    fetch
      .mockResolvedValueOnce(answer({ items: [article(1)], total: 1000 }))
      .mockReturnValueOnce(next.promise);
    const { move } = renderList();
    const row = await screen.findByText("記事 1");

    move({ ...firstPage, page: 2 });
    expect(row).toBeVisible();
    expect(row.closest("[aria-busy=true]")).not.toBeNull();

    next.reject(new TypeError("fetch failed"));
    expect(await screen.findByRole("alert")).toHaveTextContent("API から返事がありません");
    expect(row).not.toBeInTheDocument();
  });

  it("最後より後ろのページを開いたら、最後のページへ案内する", async () => {
    fetch.mockResolvedValueOnce(answer({ total: 1000, page: 51 }));
    renderList({ sort: "oldest", page: 51 });

    expect(await screen.findByText("このページに記事はありません。")).toBeVisible();
    expect(screen.getByRole("link", { name: "最後のページへ" })).toHaveAttribute(
      "href",
      "/?sort=oldest&page=50",
    );
  });

  it("記事が 1 件もなければ、そう伝える", async () => {
    fetch.mockResolvedValueOnce(answer({}));
    renderList();

    expect(await screen.findByText("記事はまだありません。")).toBeVisible();
    expect(screen.queryByRole("link", { name: "最後のページへ" })).not.toBeInTheDocument();
  });
});
