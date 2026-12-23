import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { semanticResults } from "@/test/semantic-results";
import { Verdict } from "./verdict";

function renderVerdict(results: Parameters<typeof semanticResults>[0], params = {}) {
  const conditions = parseConditions({ q: "止めたくない", ...params });
  const ranking: Ranking = { kind: "ranking", conditions, ...semanticResults(results) };
  renderInApp(<Verdict ranking={ranking} conditions={conditions} />);
}

describe("Verdict", () => {
  it("近い記事が何件あるかを、最初に伝える", () => {
    renderVerdict({ titles: ["近い記事"], near: { count: 1200, threshold: 0.4 }, total: 4490 });

    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が1,200件あります");
    expect(screen.getByText(/^4,490 件のうち/)).toBeVisible();
  });

  it("近い記事がなければ、そう伝えて、言い回しを変えるように案内する", () => {
    renderVerdict({ titles: ["遠い記事"], near: { count: 0, threshold: null } });

    expect(screen.getByRole("heading")).toHaveTextContent("この質問に近い記事は、見当たりません");
    expect(screen.getByText("言い回しを変えると、見つかることがあります。")).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("絞り込んだためにないだけなら、質問を残して、絞り込みを外せるようにする", () => {
    renderVerdict(
      { titles: ["遠い記事"], near: { count: 0, threshold: 0.4 } },
      { category: "Frontend", author: "Sato" },
    );

    expect(screen.getByRole("heading")).toHaveTextContent(
      "この絞り込みの中に、近い記事はありません",
    );
    expect(screen.getByRole("link", { name: "絞り込みをすべて外す" })).toHaveAttribute(
      "href",
      `/?${new URLSearchParams({ q: "止めたくない" })}`,
    );
  });

  it("まだ探せない記事があれば、件数を伝える", () => {
    renderVerdict({ titles: ["近い記事"], pending: 3 });

    expect(screen.getByText(/ほかに 3 件は準備中で、まだ探せません。$/)).toBeVisible();
  });
});
