import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Conditions } from "../conditions";
import { createQueryClient } from "../query-client";
import { articlesQuery } from "./queries";

const FILTERS = "category=AI%2FML&author=Sato&year=2025";

describe("articlesQuery", () => {
  const asked: string[] = [];

  beforeEach(() => {
    asked.length = 0;
    vi.stubEnv("API_ORIGIN", "http://api.test");
    vi.stubGlobal("fetch", async ({ url }: Request) => {
      asked.push(url);
      return Response.json({});
    });
  });

  const ask = (conditions: Partial<Conditions>, client = createQueryClient()) =>
    client.fetchQuery(
      articlesQuery({
        ...{ category: "AI/ML", author: "Sato", year: 2025 },
        ...{ mode: "semantic", sort: "oldest", page: 2 },
        ...conditions,
      }),
    );

  it("質問がなければ、一覧はすべての条件で、選択肢の件数は絞り込みだけで尋ねる", async () => {
    await ask({});

    expect(asked).toEqual([
      `http://api.test/api/v1/articles?${FILTERS}&sort=oldest&page=2`,
      `http://api.test/api/v1/articles/facets?${FILTERS}`,
    ]);
  });

  it.each(["semantic", "keyword"] as const)(
    "探すものがあれば、並べ替え以外の条件を付けて、選んだ方法（%s）で探してもらう",
    async (mode) => {
      await ask({ q: "検索が遅い", mode });

      const q = encodeURIComponent("検索が遅い");
      expect(asked).toEqual([
        // 意味で探したときは、近い記事を主題ごとにまとめられるように、多めに受け取る
        `http://api.test/api/v1/search/${mode}?q=${q}&${FILTERS}&page=2${mode === "semantic" ? "&per_page=100" : ""}`,
      ]);
    },
  );

  it("探すものがなければ、探し方だけを変えても、尋ね直さない", async () => {
    const client = createQueryClient();
    await ask({}, client);
    asked.length = 0;

    await ask({ mode: "keyword" }, client);

    expect(asked).toEqual([]);
  });

  it("記事を開いても、横に残した一覧は、尋ね直さない", async () => {
    const client = createQueryClient();
    await ask({}, client);
    asked.length = 0;

    await ask({ article: 940 }, client);

    expect(asked).toEqual([]);
  });
});
