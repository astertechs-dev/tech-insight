import { type Conditions, hrefWith, NO_FILTERS } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";

const EXAMPLES = {
  semantic: {
    name: "質問の例",
    examples: [
      "デプロイ中にサービスを止めたくない",
      "データベースの検索が遅い",
      "LLMの回答を評価したい",
      "ログインを安全に作りたい",
    ],
  },
  keyword: {
    name: "キーワードの例",
    examples: ["PostgreSQL", "Kubernetes", "vector database", "zero-downtime"],
  },
};

type ExamplesProps = {
  conditions: Conditions;
  /** 押したあとに呼ぶ */
  onAsk: () => void;
};

/** 押すだけで試せる例。 */
export function Examples({ conditions, onAsk }: ExamplesProps) {
  const { name, examples } = EXAMPLES[conditions.mode];
  return (
    <ul
      aria-label={name}
      // 幅が狭いときは、記事を早く見せるために、横に送れる 1 行にする
      className="flex gap-2 py-1 max-sm:-mx-gutter max-sm:scrollbar-none max-sm:overflow-x-auto max-sm:px-gutter sm:flex-wrap"
    >
      {examples.map((q) => (
        <li key={q} className="flex-none">
          <SwitchLink
            // 絞り込んだままだと、近い記事がないことがある
            href={hrefWith(conditions, { ...NO_FILTERS, q })}
            onClick={onAsk}
            className="flex min-h-8 items-center rounded-control bg-control px-3 text-ui inset-ring inset-ring-transparent hover:inset-ring-line-strong pointer-coarse:min-h-control"
          >
            {q}
          </SwitchLink>
        </li>
      ))}
    </ul>
  );
}
