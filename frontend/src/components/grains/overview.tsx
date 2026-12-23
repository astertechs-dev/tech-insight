"use client";

import { useMemo } from "react";
import type { Listing, Ranking } from "@/lib/api/queries";
import type { Conditions } from "@/lib/conditions";
import { CategoryStrip } from "../filters/category-strip";
import { GrainCanvas } from "./grain-canvas";
import { dunes, nearness } from "./layout";

type OverviewProps = {
  articles: Listing | Ranking;
  conditions: Conditions;
};

/** 並べた記事の全体を、1 件 1 粒の図で見せる。カテゴリの帯が、粒の色の説明を兼ねる。 */
export function Overview({ articles, conditions }: OverviewProps) {
  const { kind, facets } = articles;
  const asked = kind === "ranking";
  const { unit, layout } = useMemo(
    () =>
      articles.kind === "ranking"
        ? nearness(articles)
        : dunes(articles.facets.categories, articles.conditions.category),
    [articles],
  );

  const strip = (
    <CategoryStrip key="strip" categories={facets.categories} conditions={conditions} />
  );
  const figure = (
    <figure key="figure">
      <figcaption className="px-4.5 pt-3.5 pb-1 text-data text-ink-faint">
        1 粒が{asked && "、内容の違う"}記事 {unit} 件です。
      </figcaption>
      <div className="px-4.5">
        <GrainCanvas
          layout={layout}
          categories={facets.categories.map(({ name }) => name)}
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

  return (
    <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
      {asked ? [strip, figure] : [figure, strip]}
    </div>
  );
}
