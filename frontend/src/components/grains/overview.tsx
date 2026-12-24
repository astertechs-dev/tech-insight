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

/** 並べた記事の全体を、1 件 1 粒の図で見せる。 */
export function Overview({ articles, conditions, onChoose }: OverviewProps) {
  const { categories } = articles.facets;
  const figure = hasFigure(articles) && <GrainFigure articles={articles} />;
  // 探したときは、答えのすぐ下でカテゴリを選べる。どれも 0 件なら、選べるものがない
  const strip = articles.kind === "listing" && categories.some(({ count }) => count > 0) && (
    <CategoryStrip categories={categories} conditions={conditions} onChoose={onChoose} />
  );
  if (!figure && !strip) return null;

  return (
    <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
      {figure}
      {strip}
    </div>
  );
}

/** 図で見せるものがあるか。見渡せる全体も、質問との近さもなければ、図は出さない。 */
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
    <figure className="text-data text-ink-faint">
      {!asked && (
        <figcaption className="px-4.5 pt-3.5 pb-1">
          1 粒が記事 {unit} 件です。カテゴリで絞り込めます。
        </figcaption>
      )}
      <div className={`px-4.5 ${asked ? "pt-3.5" : ""}`}>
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
        <figcaption className="flex flex-wrap justify-between gap-x-3 border-t border-line px-4.5 py-2">
          <span aria-hidden>遠い</span>
          {/* 1 行に収まらなければ、図の両端の説明の下に送る */}
          <span className="order-last basis-full @min-[22rem]:order-none @min-[22rem]:basis-auto">
            1 粒が記事 {unit} 件
            <span className="hidden @lg:inline">
              です。同じ内容の記事は、1 件にまとめています。
            </span>
          </span>
          <span>{nearEnd(articles)}</span>
        </figcaption>
      )}
    </figure>
  );
}

/** 図の右の端が、何を表すか。 */
function nearEnd({ near }: Ranking): string {
  if (near.count > 0) return "濃い粒が、質問に近い記事";
  return near.threshold === null ? "この中では近い" : "質問に近い";
}
