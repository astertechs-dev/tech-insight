import type { Ranking } from "@/lib/api/queries";
import type { Distribution, Facet } from "@/lib/api/schema";

/** 記事を表す粒。位置と大きさは、図の左上から測った px */
export type Grain = {
  category: string;
  /** 質問したとき、同じカテゴリの中で、この粒の記事よりも近い記事の数 */
  rank?: number;
  x: number;
  y: number;
  radius: number;
  opacity: number;
};

export type Box = { width: number; height: number };

/** 図の描き方 */
export type Figure = {
  /** 1 粒で表す記事の数 */
  unit: number;
  /** 図の大きさに合わせて、粒の位置を決める */
  layout: (box: Box) => Grain[];
};

/** 列に積む前の粒 */
type Loose = Pick<Grain, "category" | "rank" | "opacity">;

const LARGEST_PITCH = 9;
const SMALLEST_PITCH = 1;
/** 目立たせない粒の濃さ */
export const FAINT = 0.34;

/** カテゴリごとの件数を、カテゴリの数だけの山にする。 */
export function dunes(categories: Facet[]): Figure {
  const unit = articlesPerGrain(sum(categories.map(({ count }) => count)));

  const fill = (columns: Loose[][]) =>
    categories.forEach(({ name, count }, i) => {
      const grain = { category: name, opacity: 1 };
      // 山の形は正規分布。列ごとの高さを足すと、ちょうど件数になる
      const width = columns.length / categories.length;
      const heights = columns.map((_, column) =>
        Math.exp(-(((column + 0.5) / width - i - 0.5) ** 2) / (2 * 0.25 ** 2)),
      );
      const scale = Math.ceil(count / unit) / sum(heights);
      let expected = 0;
      let placed = 0;
      heights.forEach((height, column) => {
        for (expected += height * scale; placed < Math.round(expected); placed++) {
          columns[column]?.push(grain);
        }
      });
    });
  return { unit, layout: (box) => pile(box, fill) };
}

/** 質問に近い記事ほど右になるように積む。近いと言える記事だけを濃くする。 */
export function nearness({
  distribution,
  facets,
  total,
}: Pick<Ranking, "distribution" | "facets" | "total">): Figure {
  const unit = articlesPerGrain(total);
  const near = new Map(facets.categories.map(({ name, count }) => [name, count]));

  const grains = distribution.categories.flatMap(({ name, counts }) => {
    let nearer = sum(counts); // 同じカテゴリの中で、これより近い記事の数
    return counts.flatMap((count, bin) =>
      Array.from({ length: count }, (_, i) => {
        nearer -= 1;
        return {
          category: name,
          rank: nearer,
          opacity: nearer < (near.get(name) ?? 0) ? 1 : FAINT,
          // 同じ区間の記事は、区間の中に等しい間隔で散らす
          position: (bin + (i + 0.5) / count) / counts.length,
          shown: nearer % unit === 0,
        };
      }).filter(({ shown }) => shown),
    );
  });

  const fill = (columns: Loose[][]) => {
    for (const { category, rank, opacity, position } of grains) {
      columns[Math.floor(position * columns.length)]?.push({ category, rank, opacity });
    }
  };
  return { unit, layout: (box) => pile(box, fill) };
}

/** 近さが、`nearness` の図の横軸のどこに当たるか。左端が 0、右端が 1 */
export function positionOf(similarity: number, { start, step, categories }: Distribution): number {
  const bins = categories[0]?.counts.length ?? 1;
  return (similarity - start) / (step * bins);
}

/** その点に触れている粒を答える。粒は小さいので、`reach` px まで離れていても、触れているとみなす。 */
export function grainAt(
  grains: Grain[],
  point: { x: number; y: number },
  reach: number,
): Grain | undefined {
  const near = grains
    .map((grain) => ({ grain, distance: Math.hypot(grain.x - point.x, grain.y - point.y) }))
    .filter(({ distance }) => distance <= reach);
  return near.sort((a, b) => a.distance - b.distance)[0]?.grain;
}

/** その粒と同じカテゴリの山の、頂上の真ん中にある粒を答える。 */
export function peakOf({ category }: Grain, grains: Grain[]): Grain {
  const dune = grains.filter((grain) => grain.category === category);
  const top = Math.min(...dune.map(({ y }) => y));
  const peak = dune.filter(({ y }) => y === top);
  return peak[Math.floor(peak.length / 2)]!;
}

/** 粒が多すぎて、見分けられず、動きも重くなることがないように、いくつかの記事を 1 粒にまとめる。 */
function articlesPerGrain(total: number): number {
  const units = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  return units.find((unit) => total / unit <= 2500) ?? 1000;
}

/** 粒を列に分けて、下から積む。粒の大きさは、いちばん高い列が枠に収まる範囲で、いちばん大きくする。 */
function pile({ width, height }: Box, fill: (columns: Loose[][]) => void): Grain[] {
  for (let pitch = LARGEST_PITCH; ; pitch -= 0.2) {
    const columns: Loose[][] = Array.from(
      { length: Math.max(1, Math.floor(width / pitch)) },
      () => [],
    );
    fill(columns);
    const tallest = Math.max(...columns.map((column) => column.length));
    if (tallest * pitch > height && pitch > SMALLEST_PITCH) continue;

    const step = width / columns.length;
    return columns.flatMap((column, i) =>
      column.map((grain, j) => ({
        ...grain,
        x: (i + 0.5) * step,
        y: height - (j + 0.5) * pitch,
        radius: pitch * 0.42,
      })),
    );
  }
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, n) => total + n, 0);
}
