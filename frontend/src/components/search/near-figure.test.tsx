import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Ranking } from "@/lib/api/queries";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/search-results";
import { NearFigure } from "./near-figure";

const asked = parseConditions({ q: "止めたくない" });
const FIGURE = "質問との近さごとに、記事の数を表した図。右ほど近い。";

/** 図の横軸は、0.2 から 0.6 まで */
function renderFigure(
  near: Partial<Ranking["near"]>,
  counts: Record<string, number>,
  conditions: Conditions = asked,
  others: Partial<Ranking> = {},
) {
  const categories = Object.entries(counts).map(([name, count]) => ({ name, count }));
  const results = semanticResults({ near, facets: { categories, authors: [], years: [] } });
  const ranking: Ranking = { kind: "ranking", conditions, ...results, ...others };
  return renderInApp(<NearFigure ranking={ranking} />);
}
const label = () => screen.getByRole("img").getAttribute("aria-label");

describe("NearFigure", () => {
  it("質問に近い記事が、図のどこから右に、何件あるかを、読み上げで伝える", () => {
    renderFigure({ count: 1003, threshold: 0.5 }, { "AI/ML": 0, Backend: 3, DevOps: 1000 });

    expect(label()).toBe(
      `${FIGURE}左の端を 0、右の端を 100 とすると、75 から右が近い記事で、Backend 3 件、DevOps 1,000 件`,
    );
  });

  it("近いと言い切れなければ、図でも「やや近い」とする", () => {
    renderFigure({ count: 3, threshold: 0.5, strong: false }, { Backend: 3 });

    expect(label()).toMatch(/75 から右がやや近い記事で、Backend 3 件$/);
    expect(screen.getByText("やや近い")).toBeInTheDocument();
  });

  it("カテゴリで絞り込んでいれば、図にあるカテゴリの件数だけを伝える", () => {
    const conditions = { ...asked, category: "Backend" };
    renderFigure({ count: 3, threshold: 0.5 }, { Backend: 3, DevOps: 1000 }, conditions);

    expect(label()).toMatch(/近い記事で、Backend 3 件$/);
  });

  it.each([null, 0.5])("近い記事がなければ、そう伝える（境目は %s）", (threshold) => {
    renderFigure({ count: 0, threshold }, { Backend: 0 });

    expect(label()).toBe(`${FIGURE}近いと言える記事はない`);
  });

  it("カテゴリを合わせた件数を棒の高さにし、近いところだけに色を付ける", () => {
    const distribution = {
      start: 0.2,
      step: 0.1,
      categories: [
        { name: "Backend", counts: [10, 0, 0, 1] },
        { name: "DevOps", counts: [10, 0, 5, 0] },
      ],
    };
    const { container } = renderFigure({ count: 1, threshold: 0.5 }, {}, asked, { distribution });

    const bars = [...container.querySelectorAll("rect")];
    expect(bars.map((bar) => Number(bar.getAttribute("height")))).toEqual([28, 0, 7, 1.5]);
    expect(bars.map((bar) => bar.classList.contains("fill-link"))).toEqual([
      ...[false, false, false, true],
    ]);
  });

  it("絞り込みに合う記事が 1 件もなければ、図を出さない", () => {
    const distribution = { start: 0, step: 0.1, categories: [] };
    renderFigure({ count: 0, threshold: 0.5 }, {}, asked, { distribution });

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
