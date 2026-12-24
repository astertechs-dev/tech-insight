import type { Matches, Ranking } from "@/lib/api/queries";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { ignoreSecondClick } from "@/lib/double-click";
import { nearName } from "@/lib/nearness";
import { categoryColor } from "../category";
import { SwitchLink } from "../switch-link";
import { Examples } from "./examples";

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
  // 空白で区切った語は、どれも含む記事だけを探す
  const words = conditions.q?.match(/\s/) ? "すべての語" : "この語";
  if (total > 0) return `${words}を含む記事が ${total.toLocaleString("ja-JP")} 件あります`;
  const place = chosenFilters(conditions).length > 0 ? "この絞り込みの中に、" : "";
  return `${place}${words}を含む記事はありません`;
}

type VerdictProps<T = Ranking | Matches> = {
  articles: T;
  conditions: Conditions;
  /** 質問の例を押したあとに呼ぶ */
  onAsk: () => void;
};

/** 探した結果の答え。並べた記事よりも先に見せる。 */
export function Verdict({ articles, conditions, onAsk }: VerdictProps) {
  const ranked = articles.kind === "ranking";
  const found = ranked ? articles.near.count : articles.total;
  // 件数だけを大きくする
  const [before, count, after] = verdictOn(articles).split(/(\d[\d,]*)/);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex items-center gap-4">
        <Mark
          category={found > 0 ? articles.items[0]?.article.category : undefined}
          sure={!ranked || articles.near.strong}
        />
        <div className="min-w-0">
          {/* 欄には次の質問を書き始めているかもしれないので、何に対する答えかを、ここにも書く。
              かぎ括弧の左の空きを外に出して、下の見出しと左端をそろえる */}
          <p className="-ml-1.75 truncate text-ui text-ink-muted">「{articles.conditions.q}」</p>
          <h2 className="text-verdict">
            {before}
            {count && <span className="text-numeral">{count}</span>}
            {after}
          </h2>
          <p className="mt-0.5 text-ui text-ink-faint empty:hidden">
            {ranked ? (
              <RankingHint articles={articles} conditions={conditions} />
            ) : (
              <MatchesHint articles={articles} conditions={conditions} />
            )}
          </p>
        </div>
      </div>
      {ranked && nothingLike(articles) && <Examples conditions={conditions} onAsk={onAsk} />}
    </div>
  );
}

type HintProps<T> = Pick<VerdictProps<T>, "articles" | "conditions">;

/** 質問に近い記事が、絞り込みを外しても、1 件もないか。準備中の記事があるうちは、決められない */
function nothingLike({ near, pending }: Ranking): boolean {
  return near.count === 0 && near.threshold === null && pending === 0;
}

/** 答えのあとに、次に何をすればよいかを伝える。 */
function RankingHint({ articles, conditions }: HintProps<Ranking>) {
  const { near, pending } = articles;
  const otherWays = (
    <>
      言い回しを変えるか、
      <WayLink href={hrefWith(conditions, { mode: "keyword" })}>キーワードで探す</WayLink>
      と、見つかることがあります。
    </>
  );
  if (nothingLike(articles)) return <>{otherWays}次のような質問なら、近い記事があります。</>;
  return (
    <>
      {near.count > 0 && !near.strong && (
        <span className="mr-2">質問に合う記事は、ないかもしれません。{otherWays}</span>
      )}
      {near.count === 0 && near.threshold !== null && (
        <span className="mr-2">
          <WithoutFilters conditions={conditions} />
        </span>
      )}
      {pending > 0 &&
        `あと ${pending.toLocaleString("ja-JP")} 件を準備しています。終わったものから、自動で探します。`}
    </>
  );
}

function MatchesHint({ articles: { total }, conditions }: HintProps<Matches>) {
  if (total > 0) return "題名に含む記事を先に、それぞれ新しい順に並べています。";

  const semantic = <WayLink href={hrefWith(conditions, { mode: "semantic" })}>意味で探す</WayLink>;
  return chosenFilters(conditions).length > 0 ? (
    <>
      <WithoutFilters conditions={conditions} />
      か、{semantic}と、見つかることがあります。
    </>
  ) : (
    <>同じ言葉がなくても、{semantic}と、内容の近い記事が見つかることがあります。</>
  );
}

function WithoutFilters({ conditions }: { conditions: Conditions }) {
  return <WayLink href={hrefWith(conditions, NO_FILTERS)}>絞り込みをすべて外す</WayLink>;
}

/** 答えの文の中から、ほかの探し方に移るリンク。 */
function WayLink(props: { href: string; children: string }) {
  return (
    <SwitchLink
      // 移った先の答えでは、元の探し方に戻るリンクが、同じ場所に来る
      onClick={ignoreSecondClick}
      className="font-bold text-ink underline underline-offset-3"
      {...props}
    />
  );
}

type MarkProps = {
  /** 見つかった記事のカテゴリ。見つからなければ `undefined` */
  category: string | undefined;
  /** 見つけたと言い切れるか。言い切れなければ、粒を塗らずに輪だけを描く */
  sure: boolean;
};

/** 積み上がった記事の中から、近い 1 粒が見つかったかどうかを表す絵。幅が狭ければ、文字に場所を譲る。 */
function Mark({ category, sure }: MarkProps) {
  return (
    <svg
      viewBox="0 0 44 44"
      aria-hidden
      className="hidden size-11 flex-none rounded-full bg-control @xs:block"
    >
      <g className="fill-ink-faint">
        <circle cx="12" cy="28" r="2.7" />
        <circle cx="18.2" cy="28" r="2.7" />
        <circle cx="15.1" cy="22.4" r="2.7" />
      </g>
      {category ? (
        <circle
          cx="29"
          cy="25.7"
          r={sure ? 5 : 4.1}
          strokeWidth={sure ? 0 : 1.8}
          className={`stroke-current ${sure ? "fill-current" : "fill-none"} ${categoryColor(category)}`}
        />
      ) : (
        <circle
          cx="29"
          cy="25.7"
          r="4.6"
          strokeWidth="1.7"
          strokeDasharray="3 2.4"
          className="fill-none stroke-ink-faint"
        />
      )}
    </svg>
  );
}
