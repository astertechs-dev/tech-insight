import { CircleAlert } from "lucide-react";
import { useId } from "react";
import type { Draft } from "@/lib/draft";

const NAMES: Record<keyof Draft, string> = {
  title: "タイトル",
  content: "本文",
  author: "著者",
  category: "カテゴリ",
  published_at: "公開日時",
};

type MistakesProps = {
  /** 直すところのある項目 */
  fields: (keyof Draft)[];
  /** 項目を選んだときに呼ぶ */
  onVisit: (field: keyof Draft) => void;
};

/** 直すところが 2 つ以上あるときに、まとめて見せる。1 つなら、その欄のそばで伝えるだけで足りる。 */
export function Mistakes({ fields, onVisit }: MistakesProps) {
  const id = useId();
  const many = fields.length > 1;
  return (
    // 数が変わったときに読み上げるように、はじめから置いておく
    <div role={many ? "group" : undefined} aria-labelledby={many ? id : undefined}>
      <p id={id} aria-live="polite" aria-atomic className="flex gap-1.5 text-ui text-danger">
        {many && (
          <>
            <CircleAlert size={16} aria-hidden className="mt-0.75 flex-none" />
            直すところが {fields.length} つあります
          </>
        )}
      </p>
      {many && (
        <ul className="flex flex-wrap gap-x-4">
          {fields.map((field) => (
            <li key={field}>
              <button
                type="button"
                onClick={() => onVisit(field)}
                className="min-h-control text-ui font-bold underline underline-offset-3"
              >
                {NAMES[field]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
