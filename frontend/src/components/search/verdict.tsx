import type { Ranking } from "@/lib/api/queries";
import { type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { categoryColor } from "../category";
import { SwitchLink } from "../switch-link";

/** 近い記事が何件あるかを、1 文で答える。 */
export function verdictOn({ near, pending }: Pick<Ranking, "near" | "pending">): string {
  if (near.count > 0) return `近い記事が ${near.count.toLocaleString("ja-JP")} 件あります`;
  // 準備中の記事を調べ終えるまでは、ないと言い切らない
  const yet = pending > 0 ? "まだ" : "";
  // 絞り込まなければ近い記事があるときは、境目が決まっている
  return near.threshold === null
    ? `この質問に近い記事は、${yet}見当たりません`
    : `この絞り込みの中に、近い記事は${yet}ありません`;
}

type VerdictProps = { ranking: Ranking; conditions: Conditions };

/** 質問への答え。並べた記事よりも先に見せる。 */
export function Verdict({ ranking, conditions }: VerdictProps) {
  const { near, pending, items } = ranking;
  // 件数だけを大きくする
  const [before, count, after] = verdictOn(ranking).split(/ (\S+) /);

  return (
    <div className="flex items-center gap-4">
      <Mark category={near.count > 0 ? items[0]?.article.category : undefined} />
      <div className="min-w-0">
        <h2 className="text-verdict">
          {before}
          {count && <span className="mr-1.5 ml-1 text-numeral">{count}</span>}
          {after}
        </h2>
        <p className="mt-0.5 text-ui text-ink-faint">
          <Hint ranking={ranking} conditions={conditions} />
          {pending > 0 &&
            `あと ${pending.toLocaleString("ja-JP")} 件を準備しています。終わったものから、自動で探します。`}
        </p>
      </div>
    </div>
  );
}

/** 答えのあとに、どこを見ればよいか、何をすればよいかを伝える。 */
function Hint({ ranking: { near, total, pending }, conditions }: VerdictProps) {
  if (near.count > 0) {
    return `${total.toLocaleString("ja-JP")} 件のうち、図の右側の濃い粒です。`;
  }
  if (near.threshold === null) {
    return pending === 0 && "言い回しを変えると、見つかることがあります。";
  }
  return (
    <SwitchLink
      href={hrefWith(conditions, NO_FILTERS)}
      className="mr-2 font-bold text-ink underline underline-offset-3"
    >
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
