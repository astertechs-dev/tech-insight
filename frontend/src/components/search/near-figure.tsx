import type { Ranking } from "@/lib/api/queries";
import type { Facet } from "@/lib/api/schema";
import { nearName, positionOf } from "@/lib/nearness";

const WIDTH = 136;
const HEIGHT = 28;
/** 1 件だけの区間でも、棒が見える高さ */
const SHORTEST = 1.5;

/** すべての記事の、質問との近さの分布。近いと言えるところだけに色を付ける。 */
export function NearFigure({ ranking }: { ranking: Ranking }) {
  const { near, distribution } = ranking;
  const bars = barsOf(ranking);
  if (bars.length === 0) return null;

  const step = WIDTH / bars.length;
  const tallest = Math.max(1, ...bars);
  // 区間の始まりは、小数で計算すると、わずかにずれる。区間の真ん中で比べる
  const isNear = (i: number) =>
    near.threshold !== null && distribution.start + distribution.step * (i + 0.5) > near.threshold;
  return (
    <figure className="flex-none text-data text-ink-faint">
      <svg
        role="img"
        aria-label={describe(ranking)}
        width={WIDTH}
        height={HEIGHT}
        className="block"
      >
        {bars.map((count, i) => {
          const height = count && Math.max(SHORTEST, (count / tallest) * HEIGHT);
          return (
            <rect
              key={i}
              x={i * step}
              y={HEIGHT - height}
              width={step * 0.7}
              height={height}
              className={isNear(i) ? "fill-link" : "fill-line-strong"}
            />
          );
        })}
      </svg>
      <figcaption aria-hidden className="flex justify-between">
        <span>遠い</span>
        <span>{near.threshold !== null && !near.strong && "やや"}近い</span>
      </figcaption>
    </figure>
  );
}

/** 近さの区間ごとの、すべてのカテゴリを合わせた件数 */
function barsOf({ distribution: { categories } }: Ranking): number[] {
  const bins = categories[0]?.counts ?? [];
  return bins.map((_, bin) => categories.reduce((sum, { counts }) => sum + (counts[bin] ?? 0), 0));
}

/** 図が伝えていることを、読み上げる言葉にする。 */
function describe({ near, distribution, facets, conditions }: Ranking): string {
  const figure = "質問との近さごとに、記事の数を表した図。右ほど近い。";
  if (near.count === 0 || near.threshold === null) return `${figure}近いと言える記事はない`;

  const edge = Math.round(positionOf(near.threshold, distribution) * 100);
  // 絞り込んでいても、ほかのカテゴリの件数まで届く。図にあるものだけを伝える
  const drawn = ({ name }: Facet) => !conditions.category || name === conditions.category;
  const counts = facets.categories
    .filter((category) => category.count > 0 && drawn(category))
    .map(({ name, count }) => `${name} ${count.toLocaleString("ja-JP")} 件`);
  return `${figure}左の端を 0、右の端を 100 とすると、${edge} から右が${nearName(near)}で、${counts.join("、")}`;
}
