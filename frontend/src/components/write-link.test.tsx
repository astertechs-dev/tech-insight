import { act, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArticleDetail } from "@/lib/api/schema";
import { type Draft, draftOf, DraftStore, EMPTY_DRAFT } from "@/lib/draft";
import { renderInApp } from "@/test/render";
import { EditLink, WriteLink } from "./write-link";

const path = vi.hoisted(() => ({ now: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.now }));

const ARTICLE = {
  id: 7,
  title: "題名",
  content: "本文",
  author: "Sato",
  category: "DevOps",
  published_at: "2026-01-31T00:00:00Z",
  version: 1,
} as ArticleDetail;

beforeEach(() => {
  localStorage.clear();
  path.now = "/";
});

/** ほかの画面で書いて、残しておく。 */
function keep(name: string, draft: Partial<Draft>) {
  const base = name === "new" ? undefined : { article: ARTICLE, unsettled: [] };
  new DraftStore(name).write({ draft: { ...EMPTY_DRAFT, ...draft }, base });
}

const name = () => screen.getByRole("link").textContent;

describe("記事を書く画面へのリンク", () => {
  const link = <WriteLink className="" />;

  it("書きかけがあれば、続きを書けると分かる名前にする", () => {
    keep("new", { title: "題名" });
    renderInApp(link);
    expect(name()).toBe("続きを書く");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/articles/new");
  });

  it("前に公開したときの、著者の名前だけが残っていても、書きかけとはみなさない", () => {
    keep("new", { author: "Sato" });
    renderInApp(link);
    expect(name()).toBe("記事を書く");
  });

  it("ほかのタブで書き始めたら、名前を変える", () => {
    renderInApp(link);
    expect(name()).toBe("記事を書く");

    keep("new", { content: "本文" });
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "draft:new" })));
    expect(name()).toBe("続きを書く");
  });

  it.each(["/articles/new", "/articles/7/edit"])("書いている間（%s）は、出さない", (now) => {
    path.now = now;
    renderInApp(link);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("編集する画面へのリンク", () => {
  const link = <EditLink article={ARTICLE} href="/articles/7/edit" />;

  it("保存していない変更があれば、続けられると分かる名前にする", () => {
    keep("7", { ...draftOf(ARTICLE), title: "直した題名" });
    renderInApp(link);
    expect(name()).toBe("編集を続ける");
  });

  it.each([
    ["ほかの記事の変更しか残っていなければ", "8", { title: "直した題名" }],
    ["前後の空白だけが違うのなら", "7", { ...draftOf(ARTICLE), title: " 題名 " }],
  ])("%s、名前を変えない", (_, id, draft) => {
    keep(id, draft);
    renderInApp(link);
    expect(name()).toBe("編集");
  });
});
