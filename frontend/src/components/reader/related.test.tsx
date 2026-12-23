import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticleSummary, RelatedArticles } from "@/lib/api/schema";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { Related } from "./related";

const article = (id: number, others: Partial<ArticleSummary> = {}): ArticleSummary => ({
  id,
  title: `記事 ${id}: 副題`,
  excerpt: "書き出し",
  author: "Sato",
  category: "Backend",
  published_at: "2025-09-20T00:00:00Z",
  ...others,
});

const related = (others: Partial<RelatedArticles>): RelatedArticles => ({
  similar: [],
  same_content: [],
  same_content_total: others.same_content?.length ?? 0,
  pending: 0,
  ...others,
});

const similar = (...ids: number[]) =>
  ids.map((id) => ({ article: article(id), same_content: 0, similarity: 0.9 }));

const answer = vi.fn<(id: number) => RelatedArticles>();

beforeEach(() => {
  vi.stubGlobal("fetch", async ({ url }: Request) => {
    const [, id] = /\/articles\/(\d+)\/related$/.exec(url)!;
    return Response.json(answer(Number(id)));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderRelated() {
  const relatedTo = (id: number) => (
    <Related id={id} conditions={parseConditions({ category: "Backend" })} />
  );
  const { rerender } = renderInApp(relatedTo(1));
  return { move: (id: number) => rerender(relatedTo(id)) };
}

/** 見出しの下に並んだリンクの、名前と行き先 */
async function linksUnder(name: string) {
  const heading = await screen.findByRole("heading", { level: 2, name });
  return within(heading.parentElement!)
    .getAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);
}

describe("Related", () => {
  it("内容の近い記事と、同じ内容の記事を分けて、一覧の条件を残したまま開けるようにする", async () => {
    const twins = [
      article(4, { author: "Ito", published_at: "2024-11-12T00:00:00Z" }),
      article(5, { author: "Yamamoto", published_at: "2023-10-03T00:00:00Z" }),
    ];
    answer.mockReturnValue(related({ similar: similar(3, 2), same_content: twins }));
    renderRelated();

    expect(await screen.findByRole("complementary", { name: "関連する記事" })).toBeVisible();
    await screen.findByRole("link", { name: /^記事 3/ });
    expect(await linksUnder("内容の近い記事")).toEqual([
      ["記事 3: 副題", "/articles/3?category=Backend"],
      ["記事 2: 副題", "/articles/2?category=Backend"],
    ]);
    // 題名も本文も同じなので、著者と日付で見分ける
    expect(await linksUnder("同じ内容の記事")).toEqual([
      ["IIto2024/11/12", "/articles/4?category=Backend"],
      ["YYamamoto2023/10/3", "/articles/5?category=Backend"],
    ]);
    expect(screen.queryByText(/このほかに/)).not.toBeInTheDocument();
  });

  it("別の記事に移ると、その記事に関連する記事に入れ替える", async () => {
    answer.mockImplementation((id) => related({ similar: similar(id + 1) }));
    const { move } = renderRelated();
    expect(await screen.findByRole("link", { name: /^記事 2/ })).toBeVisible();

    move(2);
    expect(await screen.findByRole("link", { name: /^記事 3/ })).toBeVisible();
    expect(screen.queryByRole("link", { name: /^記事 2/ })).not.toBeInTheDocument();
  });

  it("同じ内容の記事を並べきれなければ、残りの件数を伝える", async () => {
    answer.mockReturnValue(related({ same_content: [article(4)], same_content_total: 1_235 }));
    renderRelated();

    expect(await screen.findByText("このほかに 1,234 件")).toBeVisible();
  });

  it("近い記事がなければ、そう伝える。同じ内容の記事がなければ、見出しも出さない", async () => {
    answer.mockReturnValue(related({}));
    renderRelated();

    expect(await screen.findByText("近い記事は見当たりません")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "同じ内容の記事" })).not.toBeInTheDocument();
  });

  it("準備中の記事があれば、すべて比べられるまで、3 秒ごとに尋ね直す", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    answer.mockReturnValue(related({ pending: 2 }));
    renderRelated();
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    expect(screen.getByText("近い記事を調べています…")).toBeVisible();

    answer.mockReturnValue(related({ similar: similar(3), pending: 1 }));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await screen.findByRole("link", { name: /^記事 3/ })).toBeVisible();

    answer.mockReturnValue(related({ similar: similar(3, 2) }));
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await screen.findByRole("link", { name: /^記事 2/ })).toBeVisible();

    await vi.advanceTimersByTimeAsync(10_000);
    expect(answer).toHaveBeenCalledTimes(3);
  });
});
