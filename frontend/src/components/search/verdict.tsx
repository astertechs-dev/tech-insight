import type { Matches, Ranking } from "@/lib/api/queries";
import { chosenFilters, type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { categoryColor } from "../category";
import { SwitchLink } from "../switch-link";

const LINK_CLASSES = "font-bold text-ink underline underline-offset-3";

/** 見つかった記事が何件あるかを、1 文で答える。 */
export function verdictOn(articles: Ranking | Matches): string {
  return articles.kind === "ranking" ? verdictOnRanking(articles) : verdictOnMatches(articles);
}

function verdictOnRanking({ near, pending }: Ranking): string {
  if (near.count > 0) return `近い記事が ${near.count.toLocaleString("ja-JP")} 件あります`;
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

type VerdictProps<T = Ranking | Matches> = { articles: T; conditions: Conditions };

/** 探した結果の答え。並べた記事よりも先に見せる。 */
export function Verdict({ articles, conditions }: VerdictProps) {
  const ranked = articles.kind === "ranking";
  const found = ranked ? articles.near.count : articles.total;
  // 件数だけを大きくする
  const [before, count, after] = verdictOn(articles).split(/ (\S+) /);

  return (
    <div className="flex items-center gap-4">
      <Mark category={found > 0 ? articles.items[0]?.article.category : undefined} />
      <div className="min-w-0">
        <h2 className="text-verdict">
          {before}
          {count && <span className="mr-1.5 ml-1 text-numeral">{count}</span>}
          {after}
        </h2>
        <p className="mt-0.5 text-ui text-ink-faint">
          {ranked ? (
            <RankingHint articles={articles} conditions={conditions} />
          ) : (
            <MatchesHint articles={articles} conditions={conditions} />
          )}
          {ranked &&
            articles.pending > 0 &&
            `あと ${articles.pending.toLocaleString("ja-JP")} 件を準備しています。終わったものから、自動で探します。`}
        </p>
      </div>
    </div>
  );
}

/** 答えのあとに、どこを見ればよいか、何をすればよいかを伝える。 */
function RankingHint({ articles: { near, total, pending }, conditions }: VerdictProps<Ranking>) {
  if (near.count > 0) return `${total.toLocaleString("ja-JP")} 件のうち、図の右側の濃い粒です。`;
  if (near.threshold === null) {
    return pending === 0 && "言い回しを変えると、見つかることがあります。";
  }
  return (
    <span className="mr-2">
      <WithoutFilters conditions={conditions} />
    </span>
  );
}

function MatchesHint({ articles: { total }, conditions }: VerdictProps<Matches>) {
  if (total > 0) return "題名に含む記事を先に、それぞれ新しい順に並べています。";

  const semantic = (
    <SwitchLink href={hrefWith(conditions, { mode: "semantic" })} className={LINK_CLASSES}>
      意味で探す
    </SwitchLink>
  );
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
  return (
    <SwitchLink href={hrefWith(conditions, NO_FILTERS)} className={LINK_CLASSES}>
      絞り込みをすべて外す
    </SwitchLink>
  );
}

/** 積み上がった記事の中から、近い 1 粒が見つかったかどうかを表す絵。幅が狭ければ、文字に場所を譲る。 */
function Mark({ category }: { category: string | undefined }) {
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
        <circle cx="29" cy="25.7" r="5" className={`fill-current ${categoryColor(category)}`} />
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
