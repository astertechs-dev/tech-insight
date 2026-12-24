import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/search-results";
import { ArticleTip } from "./grain-tip";

const ask = vi.fn<(params: URLSearchParams) => Promise<Response>>();
beforeEach(() => vi.stubGlobal("fetch", ({ url }: Request) => ask(new URL(url).searchParams)));

const ranking: Ranking = {
  kind: "ranking",
  conditions: parseConditions({ q: "止めたくない", author: "Sato" }),
  ...semanticResults({ titles: ["一番", "二番"] }),
};

function tip(rank: number, unit = 1) {
  const grain = { category: "DevOps", rank, x: 0, y: 0, radius: 4, opacity: 1 };
  return <ArticleTip ranking={ranking} grain={grain} unit={unit} />;
}

describe("ArticleTip", () => {
  it("カテゴリの中での番号から、記事の並ぶページを尋ねて、題名を見せる", async () => {
    const titles = Array.from({ length: 20 }, (_, i) => `記事 ${20 + i}`);
    ask.mockResolvedValueOnce(Response.json(semanticResults({ titles, page: 2 })));
    renderInApp(tip(23));

    // 開くと、絞り込む前の一覧を横に残す
    const link = await screen.findByRole("link", { name: "記事 23" });
    const asked = new URLSearchParams({ q: "止めたくない", author: "Sato" });
    expect(link).toHaveAttribute("href", `/articles/4?${asked}`);
    expect(screen.queryByText(/近さの似た/)).not.toBeInTheDocument();
    const [params] = ask.mock.lastCall!;
    expect(Object.fromEntries(params)).toEqual({
      q: "止めたくない",
      author: "Sato",
      category: "DevOps",
      page: "2",
    });
  });

  it("通り過ぎただけの粒については、尋ねない", async () => {
    ask.mockImplementation(async (params) =>
      Response.json(semanticResults({ titles: [`${params.get("page")} ページ目`] })),
    );
    const { rerender } = renderInApp(tip(0));
    rerender(tip(20));
    rerender(tip(40));

    expect(await screen.findByRole("link", { name: "3 ページ目" })).toBeVisible();
    expect(ask).toHaveBeenCalledOnce();
  });

  it("いくつかの記事を 1 粒にまとめていれば、ほかにもあることを伝える", async () => {
    ask.mockResolvedValueOnce(Response.json(semanticResults({ titles: ["一番"] })));
    renderInApp(tip(0, 5));

    expect(await screen.findByRole("link", { name: "一番" })).toBeVisible();
    expect(screen.getByText("など、近さの似た 5 件")).toBeVisible();
  });

  it("受け取れなければ、そう伝える", async () => {
    ask.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderInApp(tip(0));

    expect(await screen.findByText("題名を受け取れませんでした")).toBeVisible();
  });
});
