import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { articleQuery } from "@/lib/api/queries";
import { DraftStore, EMPTY_DRAFT } from "@/lib/draft";
import { renderInApp } from "@/test/render";
import EditArticleNotFound from "./not-found";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useParams: () => ({ id: "7" }),
  usePathname: () => "/articles/7/edit",
  useSearchParams: () => new URLSearchParams(),
}));

const ARTICLE = {
  id: 7,
  title: "今の題名",
  content: "本文",
  author: "Sato",
  category: "DevOps",
  published_at: "2026-01-31T00:00:00Z",
  created_at: "2026-01-31T00:00:00Z",
  updated_at: "2026-01-31T00:00:00Z",
  version: 1,
};
const GONE = { type: "/problems/article-not-found", title: "記事が見つかりません", detail: "" };

const get = vi.fn<() => Response>();

beforeEach(() => {
  localStorage.clear();
  get.mockReset().mockImplementation(() => Response.json(GONE, { status: 404 }));
  vi.stubGlobal("fetch", async ({ url }: Request) =>
    url.endsWith("/articles/7") ? get() : Response.json({ categories: [], authors: [], years: [] }),
  );
});

it("消された記事の書きかけが残っていれば、取り出せる", () => {
  new DraftStore("7").write({ draft: { ...EMPTY_DRAFT, title: "書きかけの題名" } });
  renderInApp(<EditArticleNotFound />);

  expect(screen.getByRole("textbox", { name: "タイトル" })).toHaveValue("書きかけの題名");
  expect(screen.getByRole("button", { name: "新しい記事として公開する" })).toBeInTheDocument();
});

it("消される前に受け取った記事が残っていても、消されていることを伝える", () => {
  new DraftStore("7").write({ draft: { ...EMPTY_DRAFT, title: "書きかけの題名" } });
  const { client, rerender } = renderInApp(null);
  client.setQueryData(articleQuery(7).queryKey, ARTICLE);
  rerender(<EditArticleNotFound />);

  expect(screen.getByRole("button", { name: "新しい記事として公開する" })).toBeInTheDocument();
});

it("記事が元に戻っていれば、続きを編集できる。変更をすべて取り消しても、編集する画面のままにする", async () => {
  get.mockImplementation(() => Response.json(ARTICLE));
  new DraftStore("7").write({ draft: { ...EMPTY_DRAFT, title: "書きかけの題名" } });
  renderInApp(<EditArticleNotFound />);

  await waitFor(() => expect(screen.getByRole("button", { name: "保存する" })).toBeEnabled());
  const title = screen.getByRole("textbox", { name: "タイトル" });
  expect(title).toHaveValue("書きかけの題名");
  await userEvent.click(screen.getByRole("button", { name: "変更を取り消す" }));
  expect(title).toHaveValue("今の題名");
});

it("書きかけがなければ、ほかのページと同じように、ないことを伝える", () => {
  renderInApp(<EditArticleNotFound />);

  expect(screen.getByRole("heading")).toHaveTextContent("このページはありません");
});
