import { type Conditions, hrefWith } from "@/lib/conditions";
import { SwitchLink } from "../switch-link";

const QUESTIONS = [
  "デプロイ中にサービスを止めたくない",
  "データベースの検索が遅い",
  "LLMの回答の良し悪しを確かめたい",
  "ログインの仕組みを安全に作りたい",
];

type ExampleQuestionsProps = {
  conditions: Conditions;
  /** 質問したあとに呼ぶ */
  onAsk: () => void;
};

/** 押すだけで試せる質問。単語ではなく、文章で尋ねられることを伝える。 */
export function ExampleQuestions({ conditions, onAsk }: ExampleQuestionsProps) {
  return (
    <ul aria-label="質問の例" className="mt-3.5 flex flex-wrap gap-2">
      {QUESTIONS.map((q) => (
        <li key={q}>
          <SwitchLink
            href={hrefWith(conditions, { q })}
            onClick={onAsk}
            className="flex min-h-8 items-center rounded-control bg-focus/13 px-3 text-ui hover:bg-focus/24 pointer-coarse:min-h-control"
          >
            {q}
          </SwitchLink>
        </li>
      ))}
    </ul>
  );
}
