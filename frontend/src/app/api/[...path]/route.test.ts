import { inspect } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const fetch = vi.fn<typeof globalThis.fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("API_ORIGIN", "http://api:8000");
});

describe("API への受け渡し", () => {
  it("同じ URL、方法、本文で API を呼び、返事をそのまま返す", async () => {
    fetch.mockResolvedValue(
      Response.json({ id: 1 }, { status: 201, headers: { location: "/api/v1/articles/1" } }),
    );
    const request = new Request("http://localhost:3000/api/v1/articles?a=%E8%AA%9E", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "a", cookie: "theme=dark" },
      body: '{"title":"題名"}',
    });

    const response = await POST(request);

    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe("http://api:8000/api/v1/articles?a=%E8%AA%9E");
    expect(init).toMatchObject({ method: "POST", body: '{"title":"題名"}' });
    expect(Object.fromEntries(init?.headers as Headers)).toEqual({
      "content-type": "application/json",
      "idempotency-key": "a",
    });
    expect(response.status).toBe(201);
    expect(response.headers.get("location")).toBe("/api/v1/articles/1");
    expect(await response.json()).toEqual({ id: 1 });
  });

  it.each([
    ["API につながらない", "http://api:8000", "fetch failed"],
    ["API の場所の設定が間違っている", "api:8000", "API_ORIGIN"],
  ])("%sときは、理由を返し、検索した語をログに残さない", async (_, origin, cause) => {
    vi.stubEnv("API_ORIGIN", origin);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetch.mockRejectedValue(new TypeError("fetch failed"));

    const response = await GET(
      new Request("http://localhost:3000/api/v1/search/semantic?q=himitsu"),
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ title: "API から返事がありません", status: 502 });
    expect(inspect(log.mock.calls)).toContain(cause);
    expect(inspect(log.mock.calls)).not.toContain("himitsu");
  });

  it("使う人が待たずにやめたら、API の呼び出しもやめ、失敗としては記録しない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fetch.mockImplementation(async (_, init) => {
      init?.signal?.throwIfAborted();
      return Response.json({});
    });

    const response = await GET(
      new Request("http://localhost:3000/api/v1/articles", { signal: AbortSignal.abort() }),
    );

    expect(response.status).toBe(502);
    expect(log).not.toHaveBeenCalled();
  });
});
