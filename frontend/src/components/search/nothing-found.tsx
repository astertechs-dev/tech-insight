import type { Matches, Ranking } from "@/lib/api/queries";
import type { Conditions } from "@/lib/conditions";
import { Examples } from "./examples";

type NothingFoundProps = {
  articles: Ranking | Matches;
  conditions: Conditions;
  /** 例を押したあとに呼ぶ */
  onAsk: () => void;
};

/** 答えになる記事がないときに、記事の代わりに見せる案内。記事が見つかる例を並べる。 */
export function NothingFound({ articles, conditions, onAsk }: NothingFoundProps) {
  // 準備中の記事を調べ終えるまでは、ないと言い切れない
  if (articles.kind === "ranking" && articles.pending > 0) return null;
  return (
    <div className="@container max-w-240 px-gutter py-6 beside:px-12 beside:py-8">
      <p className="mb-2 text-ink-faint">
        {articles.kind === "ranking"
          ? "次のような質問なら、近い記事があります。"
          : "次の語なら、含む記事があります。"}
      </p>
      <Examples conditions={conditions} onAsk={onAsk} />
    </div>
  );
}
