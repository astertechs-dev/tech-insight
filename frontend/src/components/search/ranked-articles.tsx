"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Ranking } from "@/lib/api/queries";
import type { SemanticHit } from "@/lib/api/schema";
import { languageOf } from "@/lib/article";
import { positionOf, splitByNearness, type Topic, topicsOf } from "@/lib/nearness";
import { ListRow, type ListRowProps } from "../list/list-row";
import { SummaryButton } from "../summary-button";

type RankedArticlesProps = {
  ranking: Ranking;
  /** 横に開いている記事の番号 */
  opened: number | undefined;
  /** 記事のあとに置くもの */
  children: ReactNode;
};

/** 質問に近い順に並べる。近い記事は主題ごとにまとめ、そうでない記事は、答えと取り違えないように畳んでおく。 */
export function RankedArticles({ ranking, opened, children }: RankedArticlesProps) {
  const { near, conditions } = ranking;
  const { close, others } = splitByNearness(ranking);
  const topics = topicsOf(ranking);
  // 近い記事が 1 ページに収まらなければ、主題ごとの件数は分からない
  const whole = close.length === near.count;
  return (
    <>
      {close.length > 0 && (
        // 近さは、行ごとに読み上げている
        <p aria-hidden className="px-gutter pt-3 text-right text-data text-ink-faint">
          点が右ほど、質問に近い記事です。
        </p>
      )}
      {topics
        ? topics.map((topic) => (
            <TopicSection
              key={topic.name ?? ""}
              topic={topic}
              counted={whole}
              ranking={ranking}
              opened={opened}
            />
          ))
        : close.length > 0 && (
            <ol>
              {close.map((hit) => (
                <HitRow key={hit.article.id} hit={hit} ranking={ranking} opened={opened} />
              ))}
            </ol>
          )}
      {others.length > 0 ? (
        <FarArticles
          key={conditions.q}
          name={near.count > 0 ? "質問から離れた記事も見る" : "それでも、近い順に見る"}
          hits={others}
          ranking={ranking}
          opened={opened}
        >
          {children}
        </FarArticles>
      ) : (
        children
      )}
    </>
  );
}

type TopicSectionProps = Pick<RankedArticlesProps, "ranking" | "opened"> & {
  topic: Topic;
  /** 主題の記事がすべて並んでいて、件数を言えるか */
  counted: boolean;
};

/** 同じ主題の、近い記事。 */
function TopicSection({ topic: { name, hits }, counted, ranking, opened }: TopicSectionProps) {
  return (
    <section>
      <GroupHeading count={counted ? hits.length : undefined} lang={name && languageOf(name)}>
        {name ?? "ほかの主題の記事"}
      </GroupHeading>
      <ol>
        {hits.map((hit) => (
          <HitRow
            key={hit.article.id}
            hit={hit}
            ranking={ranking}
            opened={opened}
            as="h4"
            topicSpoken={name !== undefined}
          />
        ))}
      </ol>
    </section>
  );
}

type GroupHeadingProps = { count?: number; lang?: string; children: string };

function GroupHeading({ count, lang, children }: GroupHeadingProps) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line px-gutter pt-4 pb-2 text-ui">
      <h3 lang={lang} className="font-bold wrap-anywhere">
        {children}
      </h3>
      {count !== undefined && (
        <span className="flex-none text-ink-faint tabular-nums">{count} 件</span>
      )}
    </div>
  );
}

type HitRowProps = Pick<RankedArticlesProps, "ranking" | "opened"> &
  Pick<ListRowProps, "as" | "topicSpoken"> & { hit: SemanticHit };

/** 質問に近い順の 1 件。近い記事なら、近い記事の中での近さを、右の線の上の位置で示す。左の端が、近いと言える境目に当たる。 */
function HitRow({ hit, ranking, opened, ...others }: HitRowProps) {
  const { items, page, per_page, near, distribution, conditions } = ranking;
  const number = ((page - 1) * per_page + items.indexOf(hit) + 1).toLocaleString("ja-JP");
  const position = positionOf(hit.similarity, distribution);
  // 近い記事があると言い切れなければ、いちばん右でも近いとは限らない。数を言うと、近いと取り違える
  const sure = near.count > 0 && near.strong;
  const isNear = near.threshold !== null && hit.similarity >= near.threshold;
  return (
    <ListRow
      article={hit.article}
      conditions={conditions}
      opened={hit.article.id === opened}
      sameContent={hit.same_content}
      spoken={`近い順に ${number} 番目${sure ? `、近さ ${Math.round(position * 100)}` : ""}`}
      {...others}
    >
      {isNear && <Closeness at={(position - edgeOf(ranking)) / (1 - edgeOf(ranking))} />}
    </ListRow>
  );
}

/** 図の横軸での、近いと言えるところの左端 */
const edgeOf = ({ near, distribution }: Ranking) => positionOf(near.threshold ?? 0, distribution);

const TRACK = 56;
const RADIUS = 4;

/** 近い記事の中での近さ。右ほど近い。 */
function Closeness({ at }: { at: number }) {
  const x = RADIUS + Math.min(1, Math.max(0, at)) * (TRACK - 2 * RADIUS);
  return (
    <svg aria-hidden width={TRACK} height="12" className="flex-none">
      <line x1="0" y1="6" x2={TRACK} y2="6" className="stroke-line-strong" />
      <circle cx={x} cy="6" r={RADIUS} className="fill-link" />
    </svg>
  );
}

type FarArticlesProps = RankedArticlesProps & {
  /** 広げるボタンの名前 */
  name: string;
  hits: SemanticHit[];
};

/** 近いと言えない記事の一覧。頼まれるまでは畳んでおき、答えと取り違えないようにする。 */
function FarArticles({ name, hits, ranking, opened, children }: FarArticlesProps) {
  const details = useRef<HTMLDetailsElement>(null);
  // 続きのページや、この中の記事を開いたときに畳むと、見ているものがどこにあるのか分からない
  const needed = ranking.page > 1 || hits.some(({ article }) => article.id === opened);
  const [initially] = useState(needed); // あとの開け閉めは、ブラウザーに任せる
  useLayoutEffect(() => {
    if (needed) details.current!.open = true;
  }, [needed, ranking.page, opened]);

  return (
    <details ref={details} open={initially} className="group/details pb-4">
      <SummaryButton className="mx-gutter mt-4">{name}</SummaryButton>
      <ol className="mt-3">
        {hits.map((hit) => (
          <HitRow key={hit.article.id} hit={hit} ranking={ranking} opened={opened} />
        ))}
      </ol>
      {children}
    </details>
  );
}
