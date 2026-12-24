"use client";

import { useMemo } from "react";
import type { Articles, Listing, Ranking } from "@/lib/api/queries";
import { type Conditions, isWhole } from "@/lib/conditions";
import { CategoryStrip } from "../filters/category-strip";
import { GrainCanvas } from "./grain-canvas";
import { dunes, nearness } from "./layout";

type OverviewProps = {
  articles: Articles;
  conditions: Conditions;
  /** 絞り込みを選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 並べた記事の全体を、1 件 1 粒の図で見せる。カテゴリの帯が、粒の色の説明を兼ねる。 */
export function Overview({ articles, conditions, onChoose }: OverviewProps) {
  const { categories } = articles.facets;
  // 近い記事がなければ、どのカテゴリも 0 件になる。並べても、選べるものがない
  const strip = categories.some(({ count }) => count > 0) && (
    <CategoryStrip
      key="strip"
      categories={categories}
      conditions={conditions}
      onChoose={onChoose}
    />
  );
  const figure = hasFigure(articles) && <GrainFigure key="figure" articles={articles} />;
  if (!strip && !figure) return null;

  return (
    <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
      {articles.kind === "listing" ? [figure, strip] : [strip, figure]}
    </div>
  );
}

/**
 * 図で見せるものがあるか。
 *
 * 見渡せる全体も、質問との近さもなければ、件数を伝える帯だけにして、記事を早く見せる。
 */
function hasFigure(articles: Articles): articles is Listing | Ranking {
  return articles.kind === "ranking" || isWhole(articles.conditions);
}

function GrainFigure({ articles }: { articles: Listing | Ranking }) {
  const asked = articles.kind === "ranking";
  const { unit, layout } = useMemo(
    () => (articles.kind === "ranking" ? nearness(articles) : dunes(articles.facets.categories)),
    [articles],
  );

  return (
    <figure>
      <figcaption className="px-4.5 pt-3.5 pb-1 text-data text-ink-faint">
        1 粒が記事 {unit} 件です。
        {asked
          ? `${articles.near.count > 0 ? "濃い粒が、質問に近い記事です。" : ""}同じ内容の記事は、1 件にまとめています。`
          : "カテゴリで絞り込めます。"}
      </figcaption>
      <div className="px-4.5">
        <GrainCanvas
          layout={layout}
          categories={articles.facets.categories.map(({ name }) => name)}
          label={
            asked
              ? "質問に近い記事ほど、右に積んだ図"
              : "記事の数を、カテゴリごとの粒の山で表した図"
          }
        />
      </div>
      {asked && (
        <p
          aria-hidden
          className="flex justify-between border-t border-line px-4.5 py-2 text-data text-ink-faint"
        >
          <span>遠い</span>
          <span>{articles.near.threshold === null ? "この中では近い" : "質問に近い"}</span>
        </p>
      )}
    </figure>
  );
}
