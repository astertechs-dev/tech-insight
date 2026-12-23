import type { SemanticResults } from "@/lib/api/schema";

type Overrides = Partial<Omit<SemanticResults, "items">> & {
  /** 並べる記事の題名。前にあるものほど、質問に近い */
  titles?: string[];
};

/** 意味検索の返事を作る。何も言わなければ、並べた記事はすべて質問に近い。 */
export function semanticResults({ titles = [], ...others }: Overrides): SemanticResults {
  return {
    items: titles.map((title, i) => ({
      article: {
        id: i + 1,
        title,
        excerpt: `${title}の書き出し`,
        author: "Sato",
        category: "DevOps",
        published_at: "2025-09-20T00:00:00Z",
      },
      same_content: 0,
      similarity: 0.6 - i * 0.01,
    })),
    total: titles.length,
    page: 1,
    per_page: 20,
    near: { count: titles.length, threshold: 0.4 },
    distribution: { start: 0.2, step: 0.1, categories: [{ name: "DevOps", counts: [0, 0, 1, 0] }] },
    facets: { categories: [], authors: [], years: [] },
    pending: 0,
    ...others,
  };
}
