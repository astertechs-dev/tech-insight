import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkReadiness } from "./readiness";

describe("checkReadiness", () => {
  const fetch = vi.fn<typeof globalThis.fetch>();

  beforeEach(() => {
    fetch.mockReset();
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("API_ORIGIN", "http://api:8000");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("API が使えると答えたら、使える状態とする", async () => {
    fetch.mockResolvedValue(Response.json({ status: "ok" }));

    expect(await checkReadiness()).toEqual({ ready: true });
    expect(String(fetch.mock.calls[0]?.[0])).toBe("http://api:8000/readyz");
  });

  it("データベースが応答しないときは、API が返した理由を伝える", async () => {
    const problem = { title: "データベースが応答しません", detail: "少し待ってください。" };
    fetch.mockResolvedValue(Response.json({ ...problem, status: 503 }, { status: 503 }));

    expect(await checkReadiness()).toEqual({ ready: false, ...problem });
  });

  it.each([
    ["つながらない", () => Promise.reject(new TypeError("fetch failed"))],
    ["返事が JSON ではない", () => Promise.resolve(new Response("Bad Gateway", { status: 502 }))],
  ])("%s ときは、API から返事がないと伝える", async (_, respond) => {
    fetch.mockImplementation(respond);

    expect(await checkReadiness()).toMatchObject({
      ready: false,
      title: "API から返事がありません",
    });
  });
});
