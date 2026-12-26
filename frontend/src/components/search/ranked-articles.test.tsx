import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/search-results";
import { RankedArticles } from "./ranked-articles";

type Results = Parameters<typeof semanticResults>[0];

type Options = { q?: string; opened?: number };

function articles({ q = "止めたくない", opened, ...results }: Results & Options) {
  const ranking: Ranking = {
    kind: "ranking",
    conditions: { ...parseConditions({ q }), page: results.page ?? 1 },
    ...semanticResults(results),
  };
  return (
    <RankedArticles ranking={ranking} opened={opened}>
      続きのページ
    </RankedArticles>
  );
}

const headings = (level: number) =>
  screen.queryAllByRole("heading", { level }).map((heading) => heading.textContent);

describe("RankedArticles", () => {
  const three = ["一番: 近い", "二番: 近い", "三番: 遠い"];

  it("近い記事を主題ごとにまとめ、質問から離れた記事は畳んでおく", async () => {
    renderInApp(articles({ titles: three, near: { count: 2, threshold: 0.4 } }));

    expect(headings(3)[0]).toBe("近い");
    expect(screen.getByText("2 件")).toBeVisible();
    // 副題は、上の見出しと同じなので、目には見せない
    expect(headings(4)).toEqual(["一番: 近い", "二番: 近い"]);
    expect(screen.getByText("三番")).not.toBeVisible();

    await userEvent.click(screen.getByText("質問から離れた記事も見る"));
    expect(screen.getByText("三番")).toBeVisible();
  });

  it("近い記事が 1 ページに収まらなければ、主題の件数を言わない", () => {
    renderInApp(articles({ titles: three, near: { count: 250, threshold: 0.4 } }));

    expect(headings(3)[0]).toBe("近い");
    expect(screen.queryByText("2 件")).toBeNull();
  });

  it("同じ主題の記事がなければ、見出しを付けずに並べる", () => {
    renderInApp(articles({ titles: ["甲: 停止", "乙"] }));

    expect(headings(3)).toEqual(["甲: 停止", "乙"]);
    expect(headings(4)).toEqual([]);
  });

  it("主題を読み取れなかった記事は、最後にまとめる", () => {
    renderInApp(articles({ titles: ["甲: 停止", "乙", "丙: 停止"] }));

    expect(headings(3)).toEqual(["停止", "ほかの主題の記事"]);
  });

  it("横に見せている記事の行に、印を付ける", () => {
    renderInApp(articles({ titles: three, opened: 2 }));

    expect(screen.getByRole("link", { current: true })).toHaveTextContent("二番: 近い");
  });

  it("離れた記事を横に見せているときは、広げておく", () => {
    renderInApp(articles({ titles: three, near: { count: 2, threshold: 0.4 }, opened: 3 }));

    expect(screen.getByText("三番")).toBeVisible();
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

  it("近い記事の中での近さを、線の上の位置で示す。離れた記事には付けない", () => {
    // 近い記事は 0.4 から 0.6 まで。記事の近さは、上から 0.6、0.59、0.58
    const { container } = renderInApp(
      articles({ titles: ["甲", "乙", "丙"], near: { count: 2, threshold: 0.585 } }),
    );

    const dots = [...container.querySelectorAll("li circle")];
    const [first, second] = dots.map((dot) => Number(dot.getAttribute("cx")));
    expect(dots).toHaveLength(2);
    expect(first).toBeCloseTo(52); // 線の右の端
    expect(second).toBeLessThan(first!);
  });

  it("点が並んでいるときだけ、点の見方を、始めの行の上に書く", () => {
    const how = () => screen.queryByText("点が右ほど、質問に近い記事です。");
    const { rerender } = renderInApp(articles({ titles: ["甲"] }));
    expect(how()).toBeVisible();
    expect(how()).toHaveAttribute("aria-hidden", "true"); // 近さは、行ごとに読み上げている
    const [first] = screen.getAllByRole("listitem");
    expect(how()!.compareDocumentPosition(first!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    rerender(articles({ titles: ["甲"], near: { count: 0, threshold: null } }));
    expect(how()).not.toBeInTheDocument();
    // 近い記事が並び終えた後のページ
    rerender(articles({ titles: ["甲"], near: { count: 20, threshold: 0.4 }, page: 2 }));
    expect(how()).not.toBeInTheDocument();
  });

  it("同じ内容の記事が、ほかに何件あるかを伝える", () => {
    const { items } = semanticResults({ titles: three });
    const ranking: Ranking = {
      kind: "ranking",
      conditions: parseConditions({ q: "止めたくない" }),
      ...semanticResults({ titles: three }),
      items: items.map((hit, i) => ({ ...hit, same_content: i * 2 })),
    };
    renderInApp(
      <RankedArticles ranking={ranking} opened={undefined}>
        {null}
      </RankedArticles>,
    );

    const rows = screen.getAllByRole("listitem").map((row) => within(row).queryByText(/同じ内容/));
    expect(rows.map((text) => text?.textContent)).toEqual([
      undefined,
      "同じ内容がほかに 2 件",
      "同じ内容がほかに 4 件",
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
