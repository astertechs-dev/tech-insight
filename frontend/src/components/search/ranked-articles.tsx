"use client";

import { usePathname } from "next/navigation";
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Ranking } from "@/lib/api/queries";
import type { SemanticHit } from "@/lib/api/schema";
import { articleIn } from "@/lib/conditions";
import { Grain } from "../category";
import { positionOf } from "../grains/layout";
import { SummaryButton } from "../summary-button";
import { HitRow } from "./hit-row";

type RankedArticlesProps = {
  ranking: Ranking;
  /** 記事のあとに置くもの */
  children: ReactNode;
};

/** 質問に近い順に並べる。近い記事と、そうでない記事を分けて見せる。 */
export function RankedArticles({ ranking, children }: RankedArticlesProps) {
  const { items, near, page, per_page, distribution } = ranking;
  const reading = articleIn(usePathname()) !== undefined;

  if (near.count === 0 || near.threshold === null) {
    return (
      <FarArticles key={ranking.conditions.q} ranking={ranking}>
        {children}
      </FarArticles>
    );
  }

  const nearHere = Math.max(0, near.count - (page - 1) * per_page);
  const [close, others] = [items.slice(0, nearHere), items.slice(nearHere)];

  return (
    <>
      {close.length > 0 && (
        <NearArticles
          ranking={ranking}
          hits={close}
          belowFigure={!reading}
          edge={positionOf(near.threshold, distribution)}
        />
      )}
      {others.length > 0 && (
        <section className="mt-6 border-t border-line pt-6">
          <h2 className="px-4.5 text-ui text-ink-faint">ここからは、質問から離れた記事です</h2>
          <ol>
            {others.map((hit) => (
              <HitRow key={hit.article.id} {...rowOf(hit, ranking)} />
            ))}
          </ol>
        </section>
      )}
      {children}
    </>
  );
}

/** 1 件を並べるのに要るもの。近さは、図の横の位置と同じ物差しにして、読み上げで伝える。 */
function rowOf(hit: SemanticHit, ranking: Ranking) {
  const { items, page, per_page, near, distribution, conditions } = ranking;
  const rank = `近い順に ${((page - 1) * per_page + items.indexOf(hit) + 1).toLocaleString("ja-JP")} 番目`;
  const closeness = Math.round(positionOf(hit.similarity, distribution) * 100);
  // 近い記事があると言い切れなければ、いちばん右でも近いとは限らない。数を言うと、近いと取り違える
  const sure = near.count > 0 && near.strong;
  const spoken = sure ? `${rank}、近さ ${closeness}` : rank;
  return { hit, conditions, spoken };
}

type NearArticlesProps = {
  ranking: Ranking;
  /** `ranking` の記事のうち、近いもの */
  hits: SemanticHit[];
  /** すぐ上に図があるか。記事を読んでいる間は、図を畳んでいる */
  belowFigure: boolean;
  /** 図の横軸での、近いと言えるところの左端 */
  edge: number;
};

/** 近い記事。図とほぼ同じ横の位置に粒を置き、図から線でつなぐ。 */
function NearArticles({ ranking, hits, belowFigure, edge }: NearArticlesProps) {
  // 近い記事が図で占める幅。広すぎるときは、文字に場所を残すために縮める
  const lane = `${Math.min(0.45, 1 - edge) * 100}%`;
  const spots = hits.map(
    ({ similarity }) => ((positionOf(similarity, ranking.distribution) - edge) / (1 - edge)) * 100,
  );

  return (
    <ol style={{ "--lane": lane } as CSSProperties}>
      {hits.map((hit, i) => {
        const nearest = ranking.page === 1 && i === 0;
        return (
          <HitRow key={hit.article.id} {...rowOf(hit, ranking)} large={nearest}>
            <Trail spots={spots} at={i} fromAbove={belowFigure || i > 0} />
            <Grain
              category={hit.article.category}
              style={{ left: `${spots[i]}%` }}
              className={`absolute top-1/2 -translate-1/2 ring-4 ring-ground group-hover:ring-hover group-data-open:ring-panel ${nearest ? "size-5" : "size-3.25"}`}
            />
          </HitRow>
        );
      })}
    </ol>
  );
}

type TrailProps = {
  spots: number[];
  at: number;
  /** 上からつなぐ線も引くか */
  fromAbove: boolean;
};

/** 図の粒から、記事の粒をたどる線。隣の記事との間で、なめらかに曲がる。 */
function Trail({ spots, at, fromAbove }: TrailProps) {
  const spot = spots[at] ?? 0;
  const [above = spot, below] = [spots[at - 1], spots[at + 1]];

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
      className="absolute inset-0 size-full overflow-visible fill-none stroke-line-strong"
    >
      {fromAbove && (
        <path
          vectorEffect="non-scaling-stroke"
          d={`M${(above + spot) / 2} 0 Q${spot} 25 ${spot} 50`}
        />
      )}
      {below !== undefined && (
        <path
          vectorEffect="non-scaling-stroke"
          d={`M${spot} 50 Q${spot} 75 ${(spot + below) / 2} 100`}
        />
      )}
    </svg>
  );
}

/** 近いと言える記事がないときの一覧。頼まれるまでは畳んでおき、答えと取り違えないようにする。 */
function FarArticles({ ranking, children }: RankedArticlesProps) {
  const { items, page } = ranking;
  const details = useRef<HTMLDetailsElement>(null);
  const reading = articleIn(usePathname());
  // 続きのページや、この中の記事を開いたときに畳むと、見ているものがどこにあるのか分からない
  const needed = page > 1 || items.some(({ article }) => article.id === reading);
  const [initially] = useState(needed); // あとの開け閉めは、ブラウザーに任せる
  useLayoutEffect(() => {
    if (needed) details.current!.open = true;
  }, [needed, page, reading]);

  return (
    <details ref={details} open={initially} className="group/details mt-6">
      <SummaryButton>それでも、近い順に見る</SummaryButton>
      <ol className="mt-3">
        {items.map((hit) => (
          <HitRow key={hit.article.id} {...rowOf(hit, ranking)} />
        ))}
      </ol>
      {children}
    </details>
  );
}
