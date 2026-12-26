import { ArrowRight } from "lucide-react";
import { askHref, type Conditions, NO_FILTERS } from "@/lib/conditions";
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
    <ul aria-label={name} className="grid gap-x-10 @2xl:grid-cols-2">
      {examples.map((q) => (
        // 縦に並べる幅では、新しい記事が下に隠れないように、始めの 2 つだけにする
        <li key={q} className="@max-2xl:nth-[n+3]:hidden">
          <SwitchLink
            // 絞り込んだままだと、近い記事がないことがある
            href={askHref(conditions, { ...NO_FILTERS, q, page: 1 })}
            onClick={onAsk}
            className="group flex min-h-11 items-center justify-between gap-3 border-b border-line py-1.5"
          >
            <span className="decoration-1 underline-offset-3 group-hover:underline">{q}</span>
            <ArrowRight size={16} aria-hidden className="flex-none text-ink-faint" />
          </SwitchLink>
        </li>
      ))}
    </ul>
  );
}
