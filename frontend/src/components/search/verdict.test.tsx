import { cleanup, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Matches, Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { keywordResults, semanticResults } from "@/test/search-results";
import { Verdict } from "./verdict";

function renderVerdict(results: Parameters<typeof semanticResults>[0], params = {}) {
  const conditions = parseConditions({ q: "止めたくない", ...params });
  const ranking: Ranking = { kind: "ranking", conditions, ...semanticResults(results) };
  renderInApp(<Verdict articles={ranking} conditions={conditions} />);
}

describe("Verdict", () => {
  it("近い記事が何件あるかを、最初に伝える", () => {
    renderVerdict({ titles: ["近い記事"], near: { count: 1200, threshold: 0.4 }, total: 4490 });

    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が 1,200 件あります");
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

  it("準備中の記事があれば、件数を伝え、近い記事がないとは言い切らない", () => {
    const pending = "あと 1,200 件を準備しています。終わったものから、自動で探します。";
    renderVerdict({ near: { count: 0, threshold: null }, pending: 1200 });
    expect(screen.getByRole("heading")).toHaveTextContent(
      "この質問に近い記事は、まだ見当たりません",
    );
    expect(screen.getByText(pending)).toBeVisible();

    cleanup();
    renderVerdict({ near: { count: 0, threshold: 0.4 }, pending: 1200 }, { author: "Sato" });
    expect(screen.getByRole("heading")).toHaveTextContent(
      "この絞り込みの中に、近い記事はまだありません",
    );
    expect(screen.getByRole("link", { name: "絞り込みをすべて外す" })).toBeVisible();

    cleanup();
    renderVerdict({ titles: ["近い記事"], pending: 1200 });
    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が 1 件あります");
    expect(screen.getByText(new RegExp(`${pending}$`))).toBeVisible();
  });

  describe("キーワードで探したとき", () => {
    function renderMatches(q: string, total: number, params = {}) {
      const conditions = parseConditions({ q, mode: "keyword", ...params });
      const matches: Matches = { kind: "matches", conditions, ...keywordResults({ total }) };
      renderInApp(<Verdict articles={matches} conditions={conditions} />);
      return screen.getByRole("heading").textContent;
    }

    it("何件あるかと、並び順を伝える", () => {
      expect(renderMatches("PostgreSQL", 1200)).toBe("この語を含む記事が 1,200 件あります");
      expect(
        screen.getByText("題名に含む記事を先に、それぞれ新しい順に並べています。"),
      ).toBeVisible();
    });

    it.each(["zero-downtime AWS", "検索　索引"])(
      "空白で区切っていれば（%s）、すべての語を含む記事だけを探したことを伝える",
      (q) => {
        expect(renderMatches(q, 4)).toBe("すべての語を含む記事が 4 件あります");
      },
    );

    it("見つからなければ、同じ言葉のまま、意味で探せるようにする", () => {
      expect(renderMatches("データベース", 0)).toBe("この語を含む記事はありません");
      expect(screen.getAllByRole("link")).toHaveLength(1);
      expect(screen.getByRole("link", { name: "意味で探す" })).toHaveAttribute(
        "href",
        `/?${new URLSearchParams({ q: "データベース" })}`,
      );
    });

    it("絞り込んだ中で見つからなければ、絞り込みも外せるようにする", () => {
      expect(renderMatches("Redis", 0, { category: "Frontend" })).toBe(
        "この絞り込みの中に、この語を含む記事はありません",
      );
      expect(screen.getByRole("link", { name: "絞り込みをすべて外す" })).toHaveAttribute(
        "href",
        "/?q=Redis&mode=keyword",
      );
      expect(screen.getByRole("link", { name: "意味で探す" })).toHaveAttribute(
        "href",
        "/?q=Redis&category=Frontend",
      );
    });
  });
});
