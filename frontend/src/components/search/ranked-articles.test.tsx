import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/search-results";
import { RankedArticles } from "./ranked-articles";

const place = { path: "/" };
vi.mock("next/navigation", () => ({ usePathname: () => place.path }));
afterEach(() => void (place.path = "/"));

type Results = Parameters<typeof semanticResults>[0];

function articles({ q = "止めたくない", ...results }: Results & { q?: string }) {
  const ranking: Ranking = {
    kind: "ranking",
    conditions: { ...parseConditions({ q }), page: results.page ?? 1 },
    ...semanticResults(results),
  };
  return <RankedArticles ranking={ranking}>続きのページ</RankedArticles>;
}

const headings = (level: number) =>
  screen.queryAllByRole("heading", { level }).map((heading) => heading.textContent);

describe("RankedArticles", () => {
  const three = ["一番: 近い", "二番: 近い", "三番: 遠い"];

  it("近い記事と、質問から離れた記事を、分けて並べる", () => {
    renderInApp(articles({ titles: three, near: { count: 2, threshold: 0.4 } }));

    const far = screen.getByRole("heading", { name: "ここからは、質問から離れた記事です" });
    expect(within(far.parentElement!).getAllByRole("listitem")).toHaveLength(1);
    expect(headings(3)).toEqual(three);
  });

  it("いちばん近い記事だけは、書き出しも見せる", () => {
    const { rerender } = renderInApp(articles({ titles: three }));
    expect(screen.getByText("一番: 近いの書き出し")).toBeVisible();
    expect(screen.queryByText("二番: 近いの書き出し")).not.toBeInTheDocument();

    rerender(articles({ titles: three, page: 2, near: { count: 40, threshold: 0.4 } }));
    expect(screen.queryByText("一番: 近いの書き出し")).not.toBeInTheDocument();
  });

  it("何番目に近いかと、図の横の位置を、読み上げで伝える", () => {
    // 図は 0.2 から 0.6 までで、記事の近さは、上から 0.6、0.59、0.58
    renderInApp(articles({ titles: three, page: 2, near: { count: 21, threshold: 0.4 } }));

    expect(screen.getAllByText(/^近い順に/).map(({ textContent }) => textContent)).toEqual([
      "近い順に 21 番目、近さ 100",
      "近い順に 22 番目、近さ 97",
      "近い順に 23 番目、近さ 95",
    ]);
  });

  it.each([
    ["近い記事がない", { count: 0, threshold: null }],
    ["絞り込みの中に、近い記事がない", { count: 0, threshold: 0.4 }],
    ["近い記事があると言い切れない", { count: 3, strong: false }],
  ])("%sときは、何番目かだけを伝え、近いと取り違える数は言わない", (_, near) => {
    renderInApp(articles({ titles: three, near }));

    const spoken = screen.getAllByText(/^近い順に \d/).map(({ textContent }) => textContent);
    expect(spoken).toEqual(["近い順に 1 番目", "近い順に 2 番目", "近い順に 3 番目"]);
  });

  it("次のページでは、残っている近い記事の数で分ける", () => {
    const { rerender } = renderInApp(
      articles({ titles: three, page: 2, near: { count: 21, threshold: 0.4 } }),
    );
    const far = screen.getByRole("heading", { level: 2 });
    expect(within(far.parentElement!).getAllByRole("listitem")).toHaveLength(2);

    rerender(articles({ titles: three, page: 3, near: { count: 21, threshold: 0.4 } }));
    expect(screen.getByRole("heading", { level: 2 })).toBeVisible();
    expect(screen.getAllByRole("list")).toHaveLength(1);
  });

  it("近い記事が続いていれば、区切りを出さない", () => {
    renderInApp(articles({ titles: three, near: { count: 30, threshold: 0.4 } }));

    expect(headings(2)).toEqual([]);
  });

  describe("図の横軸が 0.2 から 0.6 までのとき", () => {
    function placed(threshold: number) {
      const { items } = semanticResults({ titles: three });
      const similarities = [0.6, 0.55, 0.5];
      const ranking: Ranking = {
        kind: "ranking",
        conditions: parseConditions({ q: "止めたくない" }),
        ...semanticResults({ titles: three, near: { count: 3, threshold } }),
        items: items.map((hit, i) => ({ ...hit, similarity: similarities[i]! })),
        distribution: {
          start: 0.2,
          step: 0.1,
          categories: [{ name: "DevOps", counts: [0, 0, 0, 3] }],
        },
      };
      const { container } = renderInApp(<RankedArticles ranking={ranking}>{null}</RankedArticles>);
      const lane = screen.getByRole("list").style.getPropertyValue("--lane");
      const grains = [...container.querySelectorAll<HTMLElement>("[style*=left]")];
      return {
        lane: Math.round(parseFloat(lane)),
        grains: grains.map(({ style }) => Math.round(parseFloat(style.left))),
      };
    }

    it("近い記事が図で占める範囲の中に、近さに応じて粒を置く", () => {
      expect(placed(0.5)).toEqual({ lane: 25, grains: [100, 50, 0] });
    });

    it("範囲が広くても、文字に半分以上の幅を残す", () => {
      expect(placed(0.3)).toEqual({ lane: 45, grains: [100, 83, 67] });
    });
  });

  it("記事を読んでいる間は、上に図がないので、1 件目の粒を上へつながない", () => {
    const lines = () => {
      const { container, unmount } = renderInApp(articles({ titles: three }));
      const counts = [...container.querySelectorAll("svg")].map((svg) => svg.children.length);
      unmount();
      return counts;
    };
    expect(lines()).toEqual([2, 2, 1]); // 上と下へ。最後の記事は、上だけ

    place.path = "/articles/2";
    expect(lines()).toEqual([1, 2, 1]);
  });

  it("同じ内容の記事が、ほかに何件あるかを伝える", () => {
    const { items } = semanticResults({ titles: three });
    const ranking: Ranking = {
      kind: "ranking",
      conditions: parseConditions({ q: "止めたくない" }),
      ...semanticResults({ titles: three }),
      items: items.map((hit, i) => ({ ...hit, same_content: i * 2 })),
    };
    renderInApp(<RankedArticles ranking={ranking}>{null}</RankedArticles>);

    const rows = screen.getAllByRole("listitem").map((row) => within(row).queryByText(/同じ内容/));
    expect(rows.map((text) => text?.textContent)).toEqual([
      undefined,
      "同じ内容の記事が、ほかに 2 件",
      "同じ内容の記事が、ほかに 4 件",
    ]);
  });

  describe("近い記事がないとき", () => {
    const none = { titles: three, near: { count: 0, threshold: null } };
    const button = () => screen.getByText("それでも、近い順に見る");

    it("畳んでおき、頼まれたら見せる", async () => {
      renderInApp(articles(none));
      expect(screen.getByText("一番")).not.toBeVisible();
      expect(screen.getByText("続きのページ")).not.toBeVisible();

      await userEvent.click(button());
      expect(screen.getByText("一番")).toBeVisible();
      expect(screen.getByText("続きのページ")).toBeVisible();
    });

    it("続きのページは開いておき、最初のページに戻っても畳まない", () => {
      const { rerender } = renderInApp(articles({ ...none, page: 2 }));
      expect(screen.getByText("一番")).toBeVisible();

      rerender(articles(none));
      expect(screen.getByText("一番")).toBeVisible();
    });

    it("畳んであっても、続きのページへ移ったら開く", () => {
      const { rerender } = renderInApp(articles(none));
      rerender(articles({ ...none, page: 2 }));
      expect(screen.getByText("一番")).toBeVisible();
    });

    it("別の質問をしたら、また畳む", async () => {
      const { rerender } = renderInApp(articles(none));
      await userEvent.click(button());

      rerender(articles({ ...none, q: "夕飯のレシピ" }));
      expect(screen.getByText("一番")).not.toBeVisible();
    });
  });
});
