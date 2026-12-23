import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DraftStore, EMPTY_DRAFT } from "@/lib/draft";
import { renderInApp } from "@/test/render";
import EditArticleNotFound from "./not-found";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useParams: () => ({ id: "7" }),
  usePathname: () => "/articles/7/edit",
}));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", async () => Response.json({ categories: [], authors: [], years: [] }));
});

it("消された記事の書きかけが残っていれば、取り出せる", () => {
  const draft = { ...EMPTY_DRAFT, title: "書きかけの題名" };
  new DraftStore("7").write({ draft, base: { version: 1, draft: EMPTY_DRAFT } });
  renderInApp(<EditArticleNotFound />);

  expect(screen.getByRole("textbox", { name: "タイトル" })).toHaveValue("書きかけの題名");
  expect(screen.getByRole("button", { name: "新しい記事として公開する" })).toBeInTheDocument();
});

it("書きかけがなければ、ほかのページと同じように、ないことを伝える", () => {
  renderInApp(<EditArticleNotFound />);

  expect(screen.getByRole("heading")).toHaveTextContent("このページはありません");
});
