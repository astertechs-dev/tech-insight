import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "../query-client";
import { articlesQuery } from "./queries";

describe("articlesQuery", () => {
  it("一覧はすべての条件で、選択肢の件数は絞り込みだけで尋ねる", async () => {
    vi.stubEnv("API_ORIGIN", "http://api.test");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async ({ url }: Request) => {
      asked.push(url);
      return Response.json({});
    });

    await createQueryClient().fetchQuery(
      articlesQuery({
        ...{ category: "AI/ML", author: "Sato", year: 2025 },
        ...{ sort: "oldest", page: 2 },
      }),
    );

    const filters = "category=AI%2FML&author=Sato&year=2025";
    expect(asked).toEqual([
      `http://api.test/api/v1/articles?${filters}&sort=oldest&page=2`,
      `http://api.test/api/v1/articles/facets?${filters}`,
    ]);
  });
});
