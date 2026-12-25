import type { Ranking } from "./api/queries";
import type { Distribution, SemanticHit, SemanticResults } from "./api/schema";
import { topicOf } from "./article";

/** 質問に近いとした記事の呼び方。質問に合うと言い切れなければ、「やや」を付ける。 */
export function nearName({ strong }: SemanticResults["near"]): string {
  return strong ? "近い記事" : "やや近い記事";
}

/** 近さが、分布の図の横軸のどこに当たるか。左端が 0、右端が 1 */
export function positionOf(similarity: number, { start, step, categories }: Distribution): number {
  const bins = categories[0]?.counts.length ?? 1;
  return (similarity - start) / (step * bins);
}

/** 同じ主題の記事のまとまり */
export type Topic = {
  /** 主題を読み取れなかった記事のまとまりなら `undefined` */
  name?: string;
  hits: SemanticHit[];
};

type Page = Pick<Ranking, "items" | "near" | "page" | "per_page">;

/** このページの記事を、質問に近い記事と、離れた記事に分ける。 */
export function splitByNearness({ items, near, page, per_page }: Page) {
  const nearHere = near.threshold === null ? 0 : Math.max(0, near.count - (page - 1) * per_page);
  return { close: items.slice(0, nearHere), others: items.slice(nearHere) };
}

/**
 * 近い記事を、主題ごとにまとめる。まとまりも、その中も、近い順に並べる。
 *
 * 同じ主題の記事が 1 組もなければ、まとめても見やすくならないので、`undefined` を返す。
 */
export function topicsOf(ranking: Page): Topic[] | undefined {
  const { close } = splitByNearness(ranking);
  const topics = new Map<string | undefined, SemanticHit[]>();
  for (const hit of close) {
    const name = topicOf(hit.article.title);
    topics.set(name, [...(topics.get(name) ?? []), hit]);
  }
  const shared = [...topics].some(([name, hits]) => name !== undefined && hits.length > 1);
  return shared ? [...topics].map(([name, hits]) => ({ name, hits })) : undefined;
}

/** このページの記事を、画面に並べる順に答える。 */
export function inShownOrder(ranking: Page): SemanticHit[] {
  const topics = topicsOf(ranking);
  if (!topics) return ranking.items;
  return [...topics.flatMap(({ hits }) => hits), ...splitByNearness(ranking).others];
}
