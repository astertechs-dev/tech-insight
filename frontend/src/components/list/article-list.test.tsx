import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticleFacets, ArticlePage, ArticleSummary } from "@/lib/api/schema";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { keywordResults, semanticResults } from "@/test/search-results";
import { ArticleList } from "./article-list";

const facets: ArticleFacets = {
  categories: [{ name: "Backend", count: 1000 }],
  authors: [],
  years: [],
};
const fetchList = vi.fn<() => Promise<Response>>();
const search = vi.fn<() => Promise<Response>>();

beforeEach(() =>
  vi.stubGlobal("fetch", async ({ url }: Request) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/facets")) return Response.json(facets);
    return pathname.includes("/search/") ? search() : fetchList();
  }),
);
afterEach(() => vi.useRealTimers());

const firstPage = parseConditions({});
const asked: Conditions = { ...firstPage, q: "止めたくない" };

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
  const { rerender } = renderInApp(<ArticleList conditions={conditions} scrollTo={() => {}} />);
  return {
    move: (conditions: Conditions) =>
      rerender(<ArticleList conditions={conditions} scrollTo={() => {}} />),
  };
}

describe("ArticleList", () => {
  it("公開した月ごとに、日本時間で区切って並べる", async () => {
    const items = [
      article(3, "2025-08-31T15:00:00Z"),
      article(2, "2025-08-31T14:59:59Z"),
      article(1, "2025-08-01T00:00:00Z"),
    ];
    fetchList.mockResolvedValueOnce(answer({ items, total: 3 }));
    renderList();

    expect(await screen.findByText("3 件を、新しい順に並べています")).toBeVisible();
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      ...["新しい記事", "2025 年 9 月", "記事 3"],
      ...["2025 年 8 月", "記事 2", "記事 1"],
    ]);
    expect(screen.queryByRole("navigation", { name: "ページの移動" })).not.toBeInTheDocument();
  });

  it("並べ替えた一覧を待つ間は、今の一覧を残し、説明もそのままにする", async () => {
    const oldest = deferred<Response>();
    fetchList
      .mockResolvedValueOnce(answer({ items: [article(1000)], total: 1000 }))
      .mockReturnValueOnce(oldest.promise);
    const { move } = renderList();
    const status = await screen.findByText("1,000 件のうち、新しい順に 1〜1 件目");

    move({ ...firstPage, sort: "oldest" });
    expect(screen.getByRole("heading", { name: "古い記事" })).toBeVisible();
    expect(screen.getByText("記事 1000")).toBeVisible();
    expect(status).toHaveTextContent("1,000 件のうち、新しい順に 1〜1 件目");

    oldest.resolve(answer({ items: [article(1)], total: 1000 }));
    expect(await screen.findByText("記事 1")).toBeVisible();
    expect(status).toHaveTextContent("1,000 件のうち、古い順に 1〜1 件目");
  });

  it("件数が同じものを選び直しても、選んだ一覧が届いたことを読み上げで伝える", async () => {
    const next = deferred<Response>();
    const page = { items: [article(1)], total: 1 };
    fetchList.mockResolvedValueOnce(answer(page)).mockReturnValueOnce(next.promise);
    const { move } = renderList({ ...firstPage, category: "Backend", author: "Ito" });
    const shown = "1 件を、新しい順に並べています";
    const status = await screen.findByText(shown);
    expect(status).toHaveTextContent(`Backend、Ito で絞り込んでいます。${shown}`);

    move({ ...firstPage, author: "Sato" });
    expect(status).toHaveTextContent(`Backend、Ito で絞り込んでいます。${shown}`);

    next.resolve(answer(page));
    await waitFor(() => expect(status).toHaveTextContent(`Sato で絞り込んでいます。${shown}`));
  });

  it("絞り込んでいなければ、絞り込みのことは伝えない", async () => {
    fetchList.mockResolvedValueOnce(answer({ items: [article(1)], total: 1 }));
    renderList();

    const status = await screen.findByText("1 件を、新しい順に並べています");
    expect(status).toHaveTextContent(/^1 件を、新しい順に並べています$/);
  });

  it("最後より後ろのページを開いたら、最後のページへ案内する", async () => {
    fetchList.mockResolvedValueOnce(answer({ total: 1000, page: 51 }));
    renderList({ ...firstPage, sort: "oldest", page: 51 });

    expect(await screen.findByText("このページに記事はありません。")).toBeVisible();
    expect(screen.getByRole("link", { name: "最後のページへ" })).toHaveAttribute(
      "href",
      "/?sort=oldest&page=50",
    );
  });

  it("記事が 1 件もなければ、そう伝える", async () => {
    fetchList.mockResolvedValueOnce(answer({}));
    renderList();

    expect(await screen.findByText("記事はまだありません。")).toBeVisible();
    expect(screen.queryByRole("link", { name: "最後のページへ" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "絞り込みをすべて外す" })).not.toBeInTheDocument();
  });

  it("絞り込んで 1 件もなければ、絞り込みを外せるようにする", async () => {
    fetchList.mockResolvedValueOnce(answer({}));
    renderList({ ...firstPage, author: "だれか", sort: "oldest" });

    expect(await screen.findByText("条件に合う記事はありません。")).toBeVisible();
    expect(screen.getByRole("link", { name: "絞り込みをすべて外す" })).toHaveAttribute(
      "href",
      "/?sort=oldest",
    );
  });

  it("記事を読んでいる間は、図を畳んで、カテゴリを、ほかの絞り込みと並べる", async () => {
    fetchList.mockResolvedValueOnce(answer({ items: [article(1)], total: 1000 }));
    const { move } = renderList();
    expect(await screen.findByRole("img")).toBeVisible();
    const filters = () => screen.getByRole("group", { name: "絞り込み" });
    const category = () => screen.getByRole("link", { name: /^Backend/ });
    expect(filters()).not.toContainElement(category());

    move({ ...firstPage, article: 1 });
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(filters()).toContainElement(category());

    move(firstPage);
    expect(screen.getByRole("img")).toBeVisible();
  });

  it("ブラウザーのタブで見分けられるように、条件とページを題名に入れる", async () => {
    fetchList.mockResolvedValue(answer({}));
    const { move } = renderList();
    expect(document.title).toBe("新しい記事 | TechInsight");

    move({ ...firstPage, category: "Backend", year: 2025, sort: "oldest", page: 2 });
    expect(document.title).toBe("古い記事（Backend、2025 年、2 ページ目） | TechInsight");

    move({ ...asked, year: 2025 });
    expect(document.title).toBe("「止めたくない」に近い記事（2025 年） | TechInsight");
  });

  describe("質問したとき", () => {
    const headings = () => screen.getAllByRole("heading").map((heading) => heading.textContent);

    it("答えが届くまで今の一覧を残し、届いたら、答え、図、近い記事の順に見せる", async () => {
      const results = deferred<Response>();
      fetchList.mockResolvedValueOnce(answer({ items: [article(1)], total: 1000 }));
      search.mockReturnValueOnce(results.promise);
      const { move } = renderList();
      const status = await screen.findByText("1,000 件のうち、新しい順に 1〜1 件目");
      const figure = screen.getByRole("img");

      move(asked);
      expect(headings()).toEqual(["新しい記事", "2025 年 9 月", "記事 1"]);

      const near = { count: 1, threshold: 0.4 };
      results.resolve(
        Response.json(semanticResults({ titles: ["近い記事", "遠い記事"], total: 449, near })),
      );
      const verdict = await screen.findByRole("heading", { name: /近い記事が\s?1\s?件あります/ });
      expect(headings().slice(1)).toEqual([
        ...["近い記事", "ここからは、質問から離れた記事です", "遠い記事"],
      ]);
      expect(status).toHaveTextContent(
        "「止めたくない」への答えです。近い記事が 1 件あります。449 件のうち、近い順に 1〜2 件目",
      );
      // 同じ図を使い続けるので、粒が今の場所から動いて並び直す
      expect(screen.getByRole("img")).toBe(figure);
      expect(verdict.compareDocumentPosition(figure)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it("質問、絞り込み、答えを一緒に読み上げ、同じ答えが続いても、変わったことを伝える", async () => {
      const near = { count: 0, threshold: 0.4 };
      const results = semanticResults({ titles: ["遠い記事"], near });
      search.mockImplementation(async () => Response.json(results));
      const { move } = renderList({ ...asked, category: "Frontend" });
      const status = screen.getByRole("status");
      const answered = (q: string) =>
        waitFor(() =>
          expect(status).toHaveTextContent(
            `「${q}」への答えです。Frontend で絞り込んでいます。この絞り込みの中に、近い記事はありません。1 件を、近い順に並べています`,
          ),
        );
      await answered("止めたくない");

      move({ ...asked, category: "Frontend", q: "速くしたい" });
      await answered("速くしたい");
    });

    it("絞り込んで 1 件もなければ、答えのところだけで伝える", async () => {
      const near = { count: 0, threshold: 0.4 };
      search.mockResolvedValueOnce(Response.json(semanticResults({ near })));
      renderList({ ...asked, author: "だれか" });

      expect(await screen.findByRole("link", { name: "絞り込みをすべて外す" })).toBeVisible();
      expect(screen.getByRole("status")).toHaveTextContent(/近い記事はありません。$/);
      expect(screen.getByRole("status")).toHaveClass("sr-only");
    });

    it("準備中の記事があれば、すべて探せるようになるまで、自動で尋ね直す", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const preparing = { near: { count: 0, threshold: null }, pending: 449 };
      search
        .mockResolvedValueOnce(Response.json(semanticResults(preparing)))
        .mockResolvedValueOnce(Response.json(semanticResults({ titles: ["近い記事"] })));
      renderList(asked);
      const status = screen.getByRole("status");
      await waitFor(() =>
        expect(status).toHaveTextContent(/この質問に近い記事は、まだ見当たりません。$/),
      );

      await vi.advanceTimersByTimeAsync(3_000);
      expect(await screen.findByRole("heading", { name: "近い記事" })).toBeVisible();

      await vi.advanceTimersByTimeAsync(10_000);
      expect(search).toHaveBeenCalledTimes(2);
    });

    it("最後より後ろのページを開いたら、最後のページへ案内する", async () => {
      const results = semanticResults({ total: 449, near: { count: 25, threshold: 0.4 } });
      search.mockResolvedValueOnce(Response.json(results));
      renderList({ ...asked, page: 24 });

      const link = await screen.findByRole("link", { name: "最後のページへ" });
      expect(new URL(link.getAttribute("href")!, "http://localhost").searchParams.get("page")).toBe(
        "23",
      );
    });
  });

  describe("キーワードで探したとき", () => {
    const matched = { ...asked, q: "Redis", mode: "keyword" as const };

    it("答えのあとに、図を挟まずに、一致した記事を並べる", async () => {
      const facets = { categories: [{ name: "Backend", count: 41 }], authors: [], years: [] };
      const titles = ["Scaling Redis", "Tuning Redis"];
      search.mockResolvedValueOnce(Response.json(keywordResults({ titles, total: 41, facets })));
      renderList(matched);

      expect(await screen.findByRole("link", { name: /^Backend/ })).toHaveTextContent("41");
      expect(screen.queryByRole("img")).not.toBeInTheDocument();
      expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
        "この語を含む記事が 41 件あります",
        ...titles,
      ]);
      expect(screen.getByText("…Scaling Redisの前後")).toBeVisible();
      expect(screen.getByRole("link", { name: "2 ページ目" })).toHaveAttribute(
        "href",
        "/?q=Redis&mode=keyword&page=2",
      );
      expect(document.title).toBe("「Redis」を含む記事 | TechInsight");
      expect(screen.getByRole("status")).toHaveTextContent(
        "「Redis」への答えです。この語を含む記事が 41 件あります。41 件のうち、題名に含む記事から順に 1〜2 件目",
      );
    });

    it("1 件もなければ、答えのところだけで伝える", async () => {
      search.mockResolvedValueOnce(Response.json(keywordResults({})));
      renderList({ ...matched, author: "だれか" });

      expect(await screen.findByRole("link", { name: "絞り込みをすべて外す" })).toBeVisible();
      expect(screen.getByRole("status")).toHaveTextContent(
        /この絞り込みの中に、この語を含む記事はありません。$/,
      );
      expect(screen.getByRole("status")).toHaveClass("sr-only");
    });
  });
});
