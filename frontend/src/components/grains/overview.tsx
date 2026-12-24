"use client";

import { useMemo } from "react";
import type { Articles, Listing, Ranking } from "@/lib/api/queries";
import type { Facet } from "@/lib/api/schema";
import { type Conditions, isWhole } from "@/lib/conditions";
import { nearName } from "@/lib/nearness";
import { CategoryStrip } from "../filters/category-strip";
import { GrainCanvas } from "./grain-canvas";
import { ArticleTip, CategoryTip } from "./grain-tip";
import { dunes, nearness, peakOf, positionOf } from "./layout";
import { Touchable } from "./touchable";

type OverviewProps = {
  articles: Articles;
  conditions: Conditions;
  /** 絞り込みを選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 並べた記事の全体を、1 件 1 粒の図で見せる。 */
export function Overview({ articles, conditions, onChoose }: OverviewProps) {
  const { categories } = articles.facets;
  const figure = hasFigure(articles) && <GrainFigure articles={articles} onChoose={onChoose} />;
  // 探したときは、答えのすぐ下でカテゴリを選べる。どれも 0 件なら、選べるものがない
  const strip = articles.kind === "listing" && categories.some(({ count }) => count > 0) && (
    <CategoryStrip categories={categories} conditions={conditions} onChoose={onChoose} />
  );
  if (!figure && !strip) return null;

  return (
    <div className="divide-y divide-line rounded-card border border-line">
      {figure}
      {strip}
    </div>
  );
}

/** 図で見せるものがあるか。見渡せる全体も、質問との近さもなければ、図は出さない。 */
function hasFigure(articles: Articles): articles is Listing | Ranking {
  return articles.kind === "ranking" || isWhole(articles.conditions);
}

type GrainFigureProps = {
  articles: Listing | Ranking;
  /** 絞り込みを選んだあとに呼ぶ */
  onChoose: () => void;
};

function GrainFigure({ articles, onChoose }: GrainFigureProps) {
  const { categories } = articles.facets;
  const asked = articles.kind === "ranking";
  const { unit, layout } = useMemo(
    () => (articles.kind === "ranking" ? nearness(articles) : dunes(articles.facets.categories)),
    [articles],
  );

  return (
    <figure className="text-data text-ink-faint">
      {!asked && (
        <figcaption className="px-4.5 pt-3.5 pb-1">
          1 粒が記事 {unit} 件です。山を押すと絞り込めます。
        </figcaption>
      )}
      <div className={`px-4.5 ${asked ? "pt-5" : ""}`}>
        <Touchable
          layout={layout}
          standIn={asked ? undefined : peakOf}
          describe={(grain) =>
            asked ? (
              <ArticleTip
                key={`${grain.category}-${grain.rank}`} // 題名を受け取れなくても、ほかの粒に触れれば、受け取り直す
                ranking={articles}
                grain={grain}
                unit={unit}
              />
            ) : (
              <CategoryTip listing={articles} name={grain.category} onChoose={onChoose} />
            )
          }
        >
          {(pointed) => (
            <>
              {asked && <NearEdge {...articles} />}
              <GrainCanvas
                layout={layout}
                categories={categories.map(({ name }) => name)}
                label={asked ? describe(articles) : "記事の数を、カテゴリごとの粒の山で表した図"}
                emphasized={asked ? undefined : pointed?.category}
              />
            </>
          )}
        </Touchable>
      </div>
      {asked && (
        <figcaption className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 border-t border-line px-4.5 py-2">
          <span aria-hidden>遠い</span>
          <span className="text-center">
            {/* 幅が足りなければ、文の切れ目で折り返す */}
            <span className="inline-block">1 粒が記事 {unit} 件。</span>
            <span className="inline-block">触れると題名が出ます</span>
            <span className="hidden @3xl:inline">。同じ内容の記事は、1 件にまとめています</span>
          </span>
          <span aria-hidden>
            {articles.near.threshold === null && "この中では"}
            {articles.near.threshold !== null && !articles.near.strong && "やや"}近い
          </span>
        </figcaption>
      )}
    </figure>
  );
}

/** どこから右の記事が近いと言えるのかを示す線。粒の後ろに引く。 */
function NearEdge({ near, distribution }: Ranking) {
  if (near.threshold === null || distribution.categories.length === 0) return null;

  return (
    <div
      aria-hidden
      style={{ left: `${positionOf(near.threshold, distribution) * 100}%` }}
      className="absolute -top-3.5 right-0 bottom-0 -z-10 border-l border-dashed border-line-strong pl-1.5"
    >
      <span className="hidden @4xl:inline">ここから右が、</span>
      {nearName(near)}
    </div>
  );
}

/** 図が伝えていることを、読み上げる言葉にする。 */
function describe({ near, distribution, facets, conditions }: Ranking): string {
  const figure = "質問に近い記事ほど、右に積んだ図。";
  if (near.count === 0 || near.threshold === null) return `${figure}近いと言える記事はない`;

  const edge = Math.round(positionOf(near.threshold, distribution) * 100);
  // 絞り込んでいても、ほかのカテゴリの件数まで届く。図にあるものだけを伝える
  const drawn = ({ name }: Facet) => !conditions.category || name === conditions.category;
  const counts = facets.categories
    .filter((category) => category.count > 0 && drawn(category))
    .map(({ name, count }) => `${name} ${count.toLocaleString("ja-JP")} 件`);
  return `${figure}左の端を 0、右の端を 100 とすると、${edge} から右が${nearName(near)}で、${counts.join("、")}`;
}
