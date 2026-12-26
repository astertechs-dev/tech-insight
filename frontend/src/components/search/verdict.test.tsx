import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Matches, Ranking } from "@/lib/api/queries";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { keywordResults, semanticResults } from "@/test/search-results";
import { Verdict } from "./verdict";

const onAsk = vi.fn<() => void>();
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
  it("近い記事が何件あるかを伝える", () => {
    renderVerdict({ titles: ["近い記事"], near: { count: 1200, threshold: 0.4 }, total: 4490 });

    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が 1,200 件あります");
  });

  it("近い記事を主題ごとにまとめて見せるときは、主題がいくつあるかも伝える", () => {
    const titles = ["甲: 停止", "乙: 停止", "丙: 監視"];
    renderVerdict({ titles });
    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が 3 件、主題は 2 つあります");

    // 主題を読み取れない記事があると、数えられない
    cleanup();
    renderVerdict({ titles: [...titles, "丁"] });
    expect(screen.getByRole("heading")).toHaveTextContent("近い記事が 4 件あります");
  });

  it("近さを表す点が並んでいるときだけ、点の見方を伝える", () => {
    const how = () => screen.queryByText("点が右ほど、質問に近い記事です。");
    renderVerdict({ titles: ["近い記事"] });
    expect(how()).toBeVisible();
    expect(how()).toHaveAttribute("aria-hidden", "true"); // 近さは、行ごとに読み上げている

    cleanup();
    renderVerdict({ titles: ["遠い記事"], near: { count: 0, threshold: null } });
    expect(how()).not.toBeInTheDocument();

    // 近い記事が並び終えた後のページ
    cleanup();
    renderVerdict({ titles: ["遠い記事"], near: { count: 20, threshold: 0.4 }, page: 2 });
    expect(how()).not.toBeInTheDocument();
  });

  it("近いと言い切れなければ、「やや近い」と伝えて、ほかの探し方を案内する", () => {
    renderVerdict({ titles: ["やや近い記事"], near: { count: 12, strong: false } });

    expect(screen.getByRole("heading")).toHaveTextContent("やや近い記事が 12 件あります");
    expect(screen.getByText(/^質問に合う記事は、ないかもしれません。/)).toBeVisible();
    expect(screen.getByRole("link", { name: "キーワードで探す" })).toHaveAttribute(
      "href",
      `/?${new URLSearchParams({ q: "止めたくない", mode: "keyword" })}`,
    );
  });

  it("近い記事がなければ、そう伝えて、ほかの探し方を案内する", () => {
    renderVerdict({ titles: ["遠い記事"], near: { count: 0, threshold: null } });

    expect(screen.getByRole("heading")).toHaveTextContent("この質問に近い記事は、見当たりません");
    expect(screen.getByRole("link", { name: "キーワードで探す" })).toHaveAttribute(
      "href",
      `/?${new URLSearchParams({ q: "止めたくない", mode: "keyword" })}`,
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

    it("見つからない質問が、空白で区切られていなければ、文章のままでは見つからないと伝える", () => {
      const hint =
        /^文章なら、下の欄で語ごとに空白で区切ってください。そのままでは見つかりません。/;
      renderMatches("サービスを止めたくない", 0);
      expect(screen.getByText(hint)).toBeVisible();

      cleanup();
      renderMatches("サービス 停止", 0);
      expect(screen.queryByText(hint)).not.toBeInTheDocument();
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

    it.each(["絞り込みをすべて外す", "意味で探す"])("「%s」を押したら、知らせる", (name) => {
      renderMatches("Redis", 0, { category: "Frontend" });
      fireEvent.click(screen.getByRole("link", { name }));
      expect(onAsk).toHaveBeenCalledOnce();
    });

    it("絞り込みを外して次の答えを待つ間も、見えている答えに合う案内を残す", () => {
      const without = parseConditions({ q: "Redis", mode: "keyword" });
      const conditions = { ...without, category: "Frontend" };
      const matches: Matches = { kind: "matches", conditions, ...keywordResults({}) };
      renderInApp(<Verdict articles={matches} conditions={without} onAsk={onAsk} />);

      expect(screen.getByRole("heading")).toHaveTextContent(/^この絞り込みの中に/);
      expect(screen.getByRole("link", { name: "絞り込みをすべて外す" })).toBeVisible();
    });
  });
});
