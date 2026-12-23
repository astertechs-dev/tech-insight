import type { DehydratedState } from "@tanstack/react-query";
import { setTimeout as sleep } from "node:timers/promises";
import { beforeEach, expect, it, vi } from "vitest";
import ArticlePage from "./page";

const answer = vi.fn<(path: string) => Response | Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", async ({ url }: Request) => answer(new URL(url).pathname));
});

/** 画面と一緒にブラウザーへ渡す、受け取ったものの種類 */
async function received(id: string): Promise<unknown[]> {
  const page = await ArticlePage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({}),
  });
  const { state } = page.props as { state: DehydratedState };
  return state.queries.map(({ queryKey }) => queryKey[0]).sort();
}

it("記事と、一覧と、関連する記事を受け取ってから、画面を返す", async () => {
  answer.mockImplementation(async (path) => {
    if (path.endsWith("/related")) await sleep(50);
    return Response.json({});
  });

  expect(await received("940")).toEqual(["article", "articles", "related"]);
});

it("関連する記事だけが遅ければ、待たずに画面を返す", async () => {
  answer.mockImplementation((path) =>
    path.endsWith("/related") ? new Promise(() => {}) : Response.json({}),
  );

  expect(await received("940")).toEqual(["article", "articles"]);
});
