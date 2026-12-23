import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { KeywordHit, TextPart } from "@/lib/api/schema";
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

describe("HitRow", () => {
  it("一致した語を、題名と本文の中で目立たせる", () => {
    const { container } = render(<HitRow hit={hit} />);

    const marks = [...container.querySelectorAll("mark")].map((mark) => mark.textContent);
    expect(marks).toEqual(["Redis", "Cache", "redis", "cache"]);
    expect(screen.getByRole("heading")).toHaveTextContent("Scaling Redis: Cache");
    expect(within(screen.getByRole("listitem")).getByText(/^…we use/)).toHaveTextContent(
      "…we use redis as a cache.",
    );
  });
});
