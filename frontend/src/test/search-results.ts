import type { ArticleSummary, KeywordResults, SemanticResults } from "@/lib/api/schema";

type Overrides<T> = Partial<Omit<T, "items">> & {
  /** 並べる記事の題名 */
  titles?: string[];
};

type SemanticOverrides = Omit<Overrides<SemanticResults>, "near"> & {
  near?: Partial<SemanticResults["near"]>;
};

/** 意味検索の返事を作る。前にある題名ほど、質問に近い。何も言わなければ、すべて質問に近い。 */
export function semanticResults({
  titles = [],
  near = {},
  ...others
}: SemanticOverrides): SemanticResults {
  return {
    items: titles.map((title, i) => ({
      article: article(i + 1, title),
      same_content: 0,
      similarity: 0.6 - i * 0.01,
    })),
    total: titles.length,
    page: 1,
    per_page: 20,
    near: { count: titles.length, threshold: 0.4, strong: near.threshold !== null, ...near },
    distribution: { start: 0.2, step: 0.1, categories: [{ name: "DevOps", counts: [0, 0, 1, 0] }] },
    facets: { categories: [], authors: [], years: [] },
    pending: 0,
    ...others,
  };
}

/** キーワード検索の返事を作る。題名は、すべてが語に一致したことにする。 */
export function keywordResults({
  titles = [],
  ...others
}: Overrides<KeywordResults>): KeywordResults {
  return {
    items: titles.map((title, i) => ({
      article: article(i + 1, title),
      same_content: 0,
      highlight: {
        title: [{ text: title, matched: true }],
        excerpt: [{ text: `…${title}の前後`, matched: false }],
      },
    })),
    total: titles.length,
    page: 1,
    per_page: 20,
    facets: { categories: [], authors: [], years: [] },
    ...others,
  };
}

function article(id: number, title: string): ArticleSummary {
  return {
    id,
    title,
    excerpt: `${title}の書き出し`,
    author: "Sato",
    category: "DevOps",
    published_at: "2025-09-20T00:00:00Z",
  };
}
