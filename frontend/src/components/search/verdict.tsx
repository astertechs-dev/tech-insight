import type { Matches, Ranking } from "@/lib/api/queries";
import { askHref, chosenFilters, type Conditions, NO_FILTERS } from "@/lib/conditions";
import { ignoreSecondClick } from "@/lib/double-click";
import { nearName, splitByNearness, topicsOf } from "@/lib/nearness";
import { SwitchLink } from "../switch-link";
import { NearFigure } from "./near-figure";

/** 見つかった記事が何件あるかを、1 文で答える。 */
export function verdictOn(articles: Ranking | Matches): string {
  return articles.kind === "ranking" ? verdictOnRanking(articles) : verdictOnMatches(articles);
}

function verdictOnRanking({ near, pending }: Ranking): string {
  if (near.count > 0) {
    return `${nearName(near)}が ${near.count.toLocaleString("ja-JP")} 件あります`;
  }
  // 準備中の記事を調べ終えるまでは、ないと言い切らない
  const yet = pending > 0 ? "まだ" : "";
  // 絞り込まなければ近い記事があるときは、境目が決まっている
  return near.threshold === null
    ? `この質問に近い記事は、${yet}見当たりません`
    : `この絞り込みの中に、近い記事は${yet}ありません`;
}

function verdictOnMatches({ total, conditions }: Matches): string {
  const words = isSeparated(conditions) ? "すべての語" : "この語";
  if (total > 0) return `${words}を含む記事が ${total.toLocaleString("ja-JP")} 件あります`;
  const place = chosenFilters(conditions).length > 0 ? "この絞り込みの中に、" : "";
  return `${place}${words}を含む記事はありません`;
}

/** 空白で区切ってあるか。区切った語は、どれも含む記事だけを探す。区切っていなければ、全体を 1 つの語として探す */
function isSeparated({ q = "" }: Conditions): boolean {
  return /\s/.test(q);
}

type VerdictProps = {
  articles: Ranking | Matches;
  conditions: Conditions;
  /** 案内のリンクで探し直したあとに呼ぶ。押したリンクは、次の答えではなくなる */
  onAsk: () => void;
};

/** 探した結果の答え。並べた記事よりも先に見せる。 */
export function Verdict({ articles, conditions, onAsk }: VerdictProps) {
  const ranked = articles.kind === "ranking";
  const topics = ranked ? topicCountOf(articles) : 0;
  // 件数だけを太くする
  const [before, count, after] = (
    topics > 0
      ? `${nearName((articles as Ranking).near)}が ${(articles as Ranking).near.count} 件、主題は ${topics} つあります`
      : verdictOn(articles)
  ).split(/(\d[\d,]* 件)/);

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-48">
        <h2>
          {before}
          {count && <strong className="font-bold">{count}</strong>}
          {after}
        </h2>
        <p className="mt-1 text-ui text-ink-faint empty:hidden">
          {ranked ? (
            <RankingHint articles={articles} conditions={conditions} onAsk={onAsk} />
          ) : (
            <MatchesHint articles={articles} conditions={conditions} onAsk={onAsk} />
          )}
        </p>
      </div>
      {ranked && <NearFigure ranking={articles} />}
    </div>
  );
}

/** 近い記事の主題がいくつあるか。すべての近い記事が見えていて、主題ごとにまとめているときだけ数える。 */
function topicCountOf(ranking: Ranking): number {
  const { near, page, per_page } = ranking;
  if (page > 1 || near.count > per_page) return 0;
  const topics = topicsOf(ranking) ?? [];
  return topics.every(({ name }) => name !== undefined) ? topics.length : 0;
}

type HintProps<T> = VerdictProps & { articles: T };

/** 質問に近い記事が、絞り込みを外しても、1 件もないか。準備中の記事があるうちは、決められない */
export function nothingLike({ near, pending }: Ranking): boolean {
  return near.count === 0 && near.threshold === null && pending === 0;
}

/** 答えのあとに、次に何をすればよいかを伝える。 */
function RankingHint({ articles, conditions, onAsk }: HintProps<Ranking>) {
  const { near, pending } = articles;
  const otherWays = (
    <>
      言い回しを変えるか、
      <WayLink href={askHref(conditions, { mode: "keyword", page: 1 })} onAsk={onAsk}>
        キーワードで探す
      </WayLink>
      と、見つかることがあります。
    </>
  );
  if (nothingLike(articles)) return otherWays;
  return (
    <>
      {near.count > 0 && !near.strong && (
        <span className="mr-2">質問に合う記事は、ないかもしれません。{otherWays}</span>
      )}
      {near.count === 0 && near.threshold !== null && (
        <span className="mr-2">
          <WithoutFilters conditions={conditions} onAsk={onAsk} />
        </span>
      )}
      {splitByNearness(articles).close.length > 0 && (
        // 近さは、行ごとに読み上げている
        <span aria-hidden className="block">
          点が右ほど、質問に近い記事です。
        </span>
      )}
      {pending > 0 &&
        `あと ${pending.toLocaleString("ja-JP")} 件を準備しています。終わったものから、自動で探します。`}
    </>
  );
}

function MatchesHint({ articles, conditions, onAsk }: HintProps<Matches>) {
  if (articles.total > 0) return "題名に含む記事を先に、それぞれ新しい順に並べています。";

  const semantic = (
    <WayLink href={askHref(conditions, { mode: "semantic", page: 1 })} onAsk={onAsk}>
      意味で探す
    </WayLink>
  );
  return (
    <>
      {!isSeparated(articles.conditions) && (
        <span className="block">
          文章なら、下の欄で語ごとに空白で区切ってください。そのままでは見つかりません。
        </span>
      )}
      {chosenFilters(articles.conditions).length > 0 ? (
        <>
          <WithoutFilters conditions={conditions} onAsk={onAsk} />
          か、{semantic}と、見つかることがあります。
        </>
      ) : (
        <>同じ言葉がなくても、{semantic}と、内容の近い記事が見つかることがあります。</>
      )}
    </>
  );
}

function WithoutFilters({ conditions, onAsk }: Omit<VerdictProps, "articles">) {
  return (
    <WayLink href={askHref(conditions, { ...NO_FILTERS, page: 1 })} onAsk={onAsk}>
      絞り込みをすべて外す
    </WayLink>
  );
}

/** 答えの文の中から、ほかの探し方に移るリンク。 */
function WayLink({ onAsk, ...props }: { href: string; onAsk: () => void; children: string }) {
  return (
    <SwitchLink
      onClick={() => {
        ignoreSecondClick(); // 移った先の答えでは、元の探し方に戻るリンクが、同じ場所に来る
        onAsk();
      }}
      className="font-bold text-ink underline underline-offset-3"
      {...props}
    />
  );
}
