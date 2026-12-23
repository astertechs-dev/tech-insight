import type { DehydratedState } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import EditArticlePage from "./page";

const answer = vi.fn<(path: string) => Response>();

beforeEach(() => {
  vi.stubGlobal("fetch", async ({ url }: Request) => answer(new URL(url).pathname));
});

/** 画面と一緒にブラウザーへ渡す、受け取ったものの種類 */
async function received(): Promise<unknown[]> {
  const page = await EditArticlePage({
    params: Promise.resolve({ id: "940" }),
    searchParams: Promise.resolve({}),
  });
  const { state } = page.props as { state: DehydratedState };
  return state.queries.map(({ queryKey }) => queryKey[0]).sort();
}

it("記事と、カテゴリや著者の候補を受け取ってから、画面を返す", async () => {
  answer.mockImplementation(() => Response.json({}));

  expect(await received()).toEqual(["article", "choices"]);
});

it("記事を受け取れなくても、画面は返す。理由は、ブラウザーが尋ね直して伝える", async () => {
  answer.mockImplementation((path) =>
    path.endsWith("/facets") ? Response.json({}) : Response.error(),
  );

  expect(await received()).toEqual(["choices"]);
});
