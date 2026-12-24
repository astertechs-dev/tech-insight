import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Matches, Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { keywordResults, semanticResults } from "@/test/search-results";
import { Verdict } from "./verdict";

const onAsk = vi.fn<() => void>();
const examples = () => screen.queryByRole("list", { name: "質問の例" });

afterEach(() => {
  window.history.replaceState(null, "", "/");
  onAsk.mockClear();
});

function renderVerdict(results: Parameters<typeof semanticResults>[0], params = {}) {
  const conditions = parseConditions({ q: "止めたくない", ...params });
  const ranking: Ranking = { kind: "ranking", conditions, ...semanticResults(results) };
  renderInApp(<Verdict articles={ranking} conditions={conditions} onAsk={onAsk} />);
}

function renderMatches(q: string, total: number, params = {}) {
  const conditions = parseConditions({ q, mode: "keyword", ...params });
  const matches: Matches = { kind: "matches", conditions, ...keywordResults({ total }) };
  renderInApp(<Verdict articles={matches} conditions={conditions} onAsk={onAsk} />);
  return screen.getByRole("heading").textContent;
}

describe("Verdict", () => {
  it("何に対する答えかと、近い記事が何件あるかを伝える", () => {
    renderVerdict({ titles: ["近い記事"], near: { count: 1200, threshold: 0.4 }, total: 4490 });

    expect(screen.getByText("「止めたくない」")).toBeVisible();
    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が 1,200 件あります");
    expect(examples()).not.toBeInTheDocument();
  });

  it("近いと言い切れなければ、「やや近い」と伝えて、ほかの探し方を案内する", () => {
    renderVerdict({ titles: ["やや近い記事"], near: { count: 12, strong: false } });

    expect(screen.getByRole("heading")).toHaveTextContent("やや近い記事が 12 件あります");
    expect(screen.getByText(/^質問に合う記事は、ないかもしれません。/)).toBeVisible();
    expect(screen.getByRole("link", { name: "キーワードで探す" })).toHaveAttribute(
      "href",
      `/?${new URLSearchParams({ q: "止めたくない", mode: "keyword" })}`,
    );
    expect(examples()).not.toBeInTheDocument();
  });

  it("次の質問に移っていても、見せている答えの質問を書く", () => {
    const [asked, next] = ["止めたくない", "速くしたい"].map((q) => parseConditions({ q }));
    const ranking: Ranking = { kind: "ranking", conditions: asked!, ...semanticResults({}) };
    renderInApp(<Verdict articles={ranking} conditions={next!} onAsk={onAsk} />);

    expect(screen.getByText("「止めたくない」")).toBeVisible();
  });

  it("近い記事がなければ、そう伝えて、ほかの探し方と、質問の例を見せる", async () => {
    renderVerdict({ titles: ["遠い記事"], near: { count: 0, threshold: null } });

    expect(screen.getByRole("heading")).toHaveTextContent("この質問に近い記事は、見当たりません");
    expect(screen.getByRole("link", { name: "キーワードで探す" })).toHaveAttribute(
      "href",
      `/?${new URLSearchParams({ q: "止めたくない", mode: "keyword" })}`,
    );
    const example = within(examples()!).getByRole("link", { name: "データベースの検索が遅い" });
    await userEvent.click(example);
    expect(new URLSearchParams(window.location.search).get("q")).toBe("データベースの検索が遅い");
    expect(onAsk).toHaveBeenCalledOnce();
  });

  it("絞り込んでいても、質問の例は、すべての記事から探す", () => {
    renderVerdict({ near: { count: 0, threshold: null } }, { category: "Frontend" });

    const [example] = within(examples()!).getAllByRole("link");
    expect(example).toHaveAttribute(
      "href",
      `/?${new URLSearchParams({ q: example!.textContent })}`,
    );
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
    expect(examples()).not.toBeInTheDocument();
  });

  it("準備中の記事があれば、件数を伝え、近い記事がないとは言い切らない", () => {
    const pending = "あと 1,200 件を準備しています。終わったものから、自動で探します。";
    renderVerdict({ near: { count: 0, threshold: null }, pending: 1200 });
    expect(screen.getByRole("heading")).toHaveTextContent(
      "この質問に近い記事は、まだ見当たりません",
    );
    expect(screen.getByText(pending)).toBeVisible();
    expect(examples()).not.toBeInTheDocument();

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

  it("探し方を変えるリンクをダブルクリックしても、同じ場所に来た、元に戻すリンクは押さない", () => {
    renderVerdict({ near: { count: 0, threshold: null } });
    fireEvent.click(screen.getByRole("link", { name: "キーワードで探す" }), { detail: 1 });
    const moved = window.location.href;
    expect(moved).toContain("mode=keyword");

    cleanup();
    renderMatches("止めたくない", 0);
    const back = screen.getByRole("link", { name: "意味で探す" });
    fireEvent.click(back, { detail: 2 });
    expect(window.location.href).toBe(moved);
    fireEvent.click(back, { detail: 1 });
    expect(window.location.href).not.toBe(moved);
  });

  describe("キーワードで探したとき", () => {
    it("何件あるかと、並び順を伝える", () => {
      expect(renderMatches("PostgreSQL", 1200)).toBe("この語を含む記事が 1,200 件あります");
      expect(screen.getByText("「PostgreSQL」")).toBeVisible();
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
