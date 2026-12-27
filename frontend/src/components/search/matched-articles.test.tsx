import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Matches } from "@/lib/api/queries";
import type { KeywordHit, TextPart } from "@/lib/api/schema";
import { parseConditions } from "@/lib/conditions";
import { renderInApp } from "@/test/render";
import { keywordResults } from "@/test/search-results";
import { MatchedArticles } from "./matched-articles";

const plain = (text: string): TextPart => ({ text, matched: false });
const matched = (text: string): TextPart => ({ text, matched: true });

const highlight: KeywordHit["highlight"] = {
  title: [plain("Scaling "), matched("Redis"), plain(": "), matched("Cache")],
  excerpt: [plain("…we use "), matched("redis"), plain(" as a "), matched("cache"), plain(".")],
};

function renderMatches() {
  const { items, ...others } = keywordResults({ titles: ["Scaling Redis: Cache"] });
  const matches: Matches = {
    kind: "matches",
    conditions: parseConditions({ q: "redis cache", mode: "keyword" }),
    items: items.map((hit) => ({ ...hit, highlight })),
    ...others,
  };
  return renderInApp(<MatchedArticles matches={matches} opened={undefined} />);
}

describe("MatchedArticles", () => {
  it("一致した語を、題名と本文の中で目立たせる", () => {
    const { container } = renderMatches();

    const marks = [...container.querySelectorAll("mark")].map((mark) => mark.textContent);
    expect(marks).toEqual(["Redis", "Cache", "redis", "cache"]);
    expect(screen.getByRole("heading")).toHaveTextContent("Scaling Redis: Cache");
    expect(within(screen.getByRole("listitem")).getByText(/^…we use/)).toHaveTextContent(
      "…we use redis as a cache.",
    );
  });

  it("英語の題名と本文は、英語の発音で読み上げられるようにする", () => {
    renderMatches();

    expect(screen.getByRole("heading")).toHaveAttribute("lang", "en");
    expect(screen.getByText(/^…we use/)).toHaveAttribute("lang", "en");
  });
});
