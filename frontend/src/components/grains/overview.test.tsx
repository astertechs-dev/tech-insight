import { cleanup, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Ranking } from "@/lib/api/queries";
import { type Conditions, parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/search-results";
import { Overview } from "./overview";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const asked = parseConditions({ q: "止めたくない" });

/** 図の読み上げの言葉。図の横軸は、0.2 から 0.6 まで */
function labelOf(
  near: Partial<Ranking["near"]>,
  counts: Record<string, number>,
  conditions: Conditions = asked,
  others: Partial<Ranking> = {},
) {
  const categories = Object.entries(counts).map(([name, count]) => ({ name, count }));
  const results = semanticResults({ near, facets: { categories, authors: [], years: [] } });
  const ranking: Ranking = { kind: "ranking", conditions, ...results, ...others };
  renderInApp(<Overview articles={ranking} conditions={conditions} onChoose={() => {}} />);
  return screen.getByRole("img").getAttribute("aria-label");
}

describe("Overview", () => {
  it("質問に近い記事が、図のどこから右に、何件あるかを、読み上げで伝える", () => {
    const near = { count: 1003, threshold: 0.5 };
    expect(labelOf(near, { "AI/ML": 0, Backend: 3, DevOps: 1000 })).toBe(
      "質問に近い記事ほど、右に積んだ図。左の端を 0、右の端を 100 とすると、75 から右が近い記事で、Backend 3 件、DevOps 1,000 件",
    );
  });

  it("近いと言い切れなければ、図でも「やや近い」とする", () => {
    const near = { count: 3, threshold: 0.5, strong: false };
    expect(labelOf(near, { Backend: 3 })).toMatch(/75 から右がやや近い記事で、Backend 3 件$/);
    expect(screen.getByText(/やや近い記事$/)).toBeInTheDocument();
    expect(screen.getByText("やや近い")).toBeInTheDocument();
  });

  it("カテゴリで絞り込んでいれば、図にあるカテゴリの件数だけを伝える", () => {
    const near = { count: 3, threshold: 0.5 };
    const conditions = { ...asked, category: "Backend" };
    expect(labelOf(near, { Backend: 3, DevOps: 1000 }, conditions)).toMatch(
      /近い記事で、Backend 3 件$/,
    );
  });

  it("絞り込みに合う記事が 1 件もなければ、粒のない図に、境目の線だけを引かない", () => {
    labelOf({ count: 1, threshold: 0.5 }, { Backend: 1 });
    expect(screen.getByText(/近い記事$/)).toBeInTheDocument();
    cleanup();

    const distribution = { start: 0, step: 0.1, categories: [] };
    labelOf({ count: 0, threshold: 0.5 }, { Backend: 1 }, asked, { distribution });
    expect(screen.queryByText(/近い記事$/)).not.toBeInTheDocument();
  });

  it.each([null, 0.5])("近い記事がなければ、そう伝える（境目は %s）", (threshold) => {
    expect(labelOf({ count: 0, threshold }, { Backend: 0 })).toBe(
      "質問に近い記事ほど、右に積んだ図。近いと言える記事はない",
    );
  });
});
