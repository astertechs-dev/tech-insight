import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { articlesQuery } from "@/lib/api/queries";
import type { ArticleFacets, ArticlePage, ArticleSummary } from "@/lib/api/schema";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { deferred } from "@/test/deferred";
import { renderInApp } from "@/test/render";
import { keywordResults, semanticResults } from "@/test/search-results";
import { useAnswer } from "../answer";
import { PATIENCE_MS } from "../waiting";
import { ArticleList } from "./article-list";
import { ListHead } from "./list-head";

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
  const { rerender } = renderInApp(<Pane conditions={conditions} />);
  return { move: (conditions: Conditions) => rerender(<Pane conditions={conditions} />) };
}

/** 画面の左の、見出しと一覧 */
function Pane({ conditions }: { conditions: Conditions }) {
  const { data, outdated, failure } = useAnswer(articlesQuery(conditions));
  return (
    <>
      <ListHead
        articles={data}
        conditions={conditions}
        waiting={outdated}
        failed={failure !== null}
        onAsk={() => {}}
      />
      <ArticleList conditions={conditions} opened={conditions.article} onMove={() => {}} />
    </>
  );
}

describe("一覧の見出しと、並んだ記事", () => {
  it("公開した日の順に並べ、日付は日本時間で見せる", async () => {
    const items = [
      article(3, "2025-08-31T15:00:00Z"),
      article(2, "2025-08-31T14:59:59Z"),
      article(1, "2025-08-01T00:00:00Z"),
    ];
    fetchList.mockResolvedValueOnce(answer({ items, total: 3 }));
    renderList();

    expect(await screen.findByText("3 件を、新しい順に並べています")).toBeVisible();
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      ...["すべての記事", "記事 3", "記事 2", "記事 1"],
    ]);
    expect(screen.getAllByRole("time").map((time) => time.textContent)).toEqual([
      ...["2025/9/1", "2025/8/31", "2025/8/1"],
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
    expect(screen.getByRole("link", { name: "古い順" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("記事 1000")).toBeVisible();
    expect(status).toHaveTextContent("1,000 件のうち、新しい順に 1〜1 件目");

    oldest.resolve(answer({ items: [article(1)], total: 1000 }));
    expect(await screen.findByText("記事 1")).toBeVisible();
    expect(status).toHaveTextContent("1,000 件のうち、古い順に 1〜1 件目");
  });

  it("次のものを長く待つときは、一覧か、質問の答えかに合わせて、待っていることを伝える", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const oldest = deferred<Response>();
    fetchList
      .mockResolvedValueOnce(answer({ items: [article(1000)], total: 1000 }))
      .mockReturnValueOnce(oldest.promise);
    search.mockReturnValueOnce(deferred<Response>().promise);
    const { move } = renderList();
    await screen.findByText("記事 1000");

    move({ ...firstPage, sort: "oldest" });
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE_MS));
    const waiting = screen.getByText("記事を読み込んでいます…");
    expect(waiting).toBeVisible();

    oldest.resolve(answer({ items: [article(1)], total: 1000 }));
    await screen.findByText("記事 1");
    expect(waiting).not.toBeInTheDocument();

    move(asked);
    await act(() => vi.advanceTimersByTimeAsync(PATIENCE_MS));
    expect(screen.getByText("探しています…")).toBeVisible();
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
      "/articles?sort=oldest&page=50",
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
      "/articles?sort=oldest",
    );
  });

  it("絞り込みを外した一覧を待つ間も、押したリンクを残す", async () => {
    const all = deferred<Response>();
    fetchList.mockResolvedValueOnce(answer({})).mockReturnValueOnce(all.promise);
    const { move } = renderList({ ...firstPage, author: "だれか" });
    const wayOut = await screen.findByRole("link", { name: "絞り込みをすべて外す" });

    move(firstPage);
    expect(wayOut).toBeVisible();

    all.resolve(answer({ items: [article(1)], total: 1 }));
    expect(await screen.findByText("記事 1")).toBeVisible();
    expect(wayOut).not.toBeInTheDocument();
  });

  it("記事を開いている間は、画面の見出しを記事に譲り、開いている行に印を付ける", async () => {
    fetchList.mockResolvedValueOnce(answer({ items: [article(1), article(2)], total: 2 }));
    const { move } = renderList();
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("すべての記事");

    move({ ...firstPage, article: 2 });
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    const row = screen.getByRole("heading", { name: "記事 2" });
    expect(row.querySelector("a")).toHaveAttribute("aria-current", "true");
  });

  it("ブラウザーのタブで見分けられるように、条件とページを題名に入れる", async () => {
    fetchList.mockResolvedValue(answer({}));
    const { move } = renderList();
    expect(document.title).toBe("すべての記事 | TechInsight");

    move({ ...firstPage, category: "Backend", year: 2025, sort: "oldest", page: 2 });
    expect(document.title).toBe("Backend、2025 年 の記事（2 ページ目） | TechInsight");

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

      move(asked);
      expect(headings()).toEqual(["止めたくない", "記事 1"]);

      const near = { count: 1, threshold: 0.4 };
      results.resolve(
        Response.json(semanticResults({ titles: ["近い記事", "遠い記事"], total: 449, near })),
      );
      const verdict = await screen.findByRole("heading", { name: /近い記事が\s?1\s?件あります/ });
      expect(headings().slice(0, 3)).toEqual(["止めたくない", verdict.textContent, "近い記事"]);
      expect(screen.getByText("遠い記事")).not.toBeVisible(); // 離れた記事は畳んでおく
      const figure = screen.getByRole("img");
      expect(status).toHaveTextContent(
        "「止めたくない」への答えです。近い記事が 1 件あります。449 件のうち、近い順に 1〜2 件目",
      );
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

      expect(await screen.findByRole("link", { name: /^Backend/, hidden: true })).toHaveTextContent(
        "41",
      );
      expect(screen.queryByRole("img")).not.toBeInTheDocument();
      expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
        "「Redis」を含む記事",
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
