import { beforeEach, describe, expect, it, vi } from "vitest";
import { callApi } from "./client";
import { ApiError, NO_ANSWER } from "./error";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
});

function getArticle() {
  return callApi((api) =>
    api.GET("/api/v1/articles/{article_id}", { params: { path: { article_id: 7 } } }),
  );
}

async function reasonOf(answer: Promise<unknown>) {
  const error: unknown = await answer.catch((error: unknown) => error);
  expect(error).toBeInstanceOf(ApiError);
  return (error as ApiError).reason;
}

describe("callApi", () => {
  it("成功したら、中身だけを返す", async () => {
    fetch.mockResolvedValue(Response.json({ id: 7, title: "題名" }));

    expect(await getArticle()).toEqual({ id: 7, title: "題名" });
    expect((fetch.mock.calls[0]?.[0] as Request).url).toBe(
      "http://localhost:8000/api/v1/articles/7",
    );
  });

  it("API が断ったら、API が返した理由を伝える", async () => {
    const problem = {
      type: "/problems/article-not-found",
      title: "記事が見つかりません",
      status: 404,
      detail: "一覧から探し直してください。",
      errors: [],
    };
    fetch.mockResolvedValue(Response.json(problem, { status: 404 }));

    expect(await reasonOf(getArticle())).toEqual(problem);
  });

  it.each([
    ["つながらない", () => Promise.reject(new TypeError("fetch failed"))],
    ["理由の形をしていない", () => Promise.resolve(new Response("Bad Gateway", { status: 502 }))],
    ["中身がない", () => Promise.resolve(new Response(null, { status: 500 }))],
  ])("%sときは、API から返事がないと伝える", async (_, respond) => {
    fetch.mockImplementation(respond);

    expect(await reasonOf(getArticle())).toMatchObject({ title: "API から返事がありません" });
  });

  it("使う人の端末がネットワークにつながっていなければ、API のせいにしない", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));

    const reason = await reasonOf(getArticle());
    expect(reason).toMatchObject({ title: "ネットワークにつながっていません" });
    expect(reason.type).toBe(NO_ANSWER.type); // 返事がないときと同じように、届いたかは分からない
  });

  it("API の場所の設定が間違っているときも、ほかの失敗と同じように伝える", async () => {
    vi.stubEnv("API_ORIGIN", "api:8000");
    fetch.mockResolvedValue(Response.json({ id: 7, title: "題名" }));

    expect(await reasonOf(getArticle())).toMatchObject({ title: "API から返事がありません" });
  });

  it("画面のサーバーで待つ時間が過ぎたら、API から返事がないと伝える", async () => {
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    fetch.mockImplementation(async (_, init) => {
      init?.signal?.throwIfAborted();
      return Response.json({ id: 7 });
    });

    expect(await reasonOf(getArticle())).toMatchObject({ title: "API から返事がありません" });
  });
});
