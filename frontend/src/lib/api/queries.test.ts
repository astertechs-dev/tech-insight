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

  const ask = (conditions: Partial<Conditions>) =>
    createQueryClient().fetchQuery(
      articlesQuery({
        ...{ category: "AI/ML", author: "Sato", year: 2025 },
        ...{ sort: "oldest", page: 2 },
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

  it("質問があれば、並べ替え以外の条件を付けて、内容の近い順に並べてもらう", async () => {
    await ask({ q: "検索が遅い" });

    const q = encodeURIComponent("検索が遅い");
    expect(asked).toEqual([`http://api.test/api/v1/search/semantic?q=${q}&${FILTERS}&page=2`]);
  });
});
