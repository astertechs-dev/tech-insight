import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { KeywordHit, TextPart } from "@/lib/api/schema";
import { renderInApp } from "@/test/render";
import { HitRow } from "./hit-row";

const plain = (text: string): TextPart => ({ text, matched: false });
const matched = (text: string): TextPart => ({ text, matched: true });

const hit: KeywordHit = {
  article: {
    id: 1,
    title: "Scaling Redis: Cache",
    excerpt: "書き出し",
    author: "Sato",
    category: "Backend",
    published_at: "2025-09-20T00:00:00Z",
  },
  same_content: 0,
  highlight: {
    title: [plain("Scaling "), matched("Redis"), plain(": "), matched("Cache")],
    excerpt: [plain("…we use "), matched("redis"), plain(" as a "), matched("cache"), plain(".")],
  },
};

const conditions = { mode: "keyword", q: "redis cache", sort: "newest", page: 1 } as const;

describe("HitRow", () => {
  it("一致した語を、題名と本文の中で目立たせる", () => {
    const { container } = renderInApp(<HitRow hit={hit} conditions={conditions} />);

    const marks = [...container.querySelectorAll("mark")].map((mark) => mark.textContent);
    expect(marks).toEqual(["Redis", "Cache", "redis", "cache"]);
    expect(screen.getByRole("heading")).toHaveTextContent("Scaling Redis: Cache");
    expect(within(screen.getByRole("listitem")).getByText(/^…we use/)).toHaveTextContent(
      "…we use redis as a cache.",
    );
  });

  it("英語の題名と本文は、英語の発音で読み上げられるようにする", () => {
    renderInApp(<HitRow hit={hit} conditions={conditions} />);

    expect(screen.getByRole("heading")).toHaveAttribute("lang", "en");
    expect(screen.getByText(/^…we use/)).toHaveAttribute("lang", "en");
  });
});
