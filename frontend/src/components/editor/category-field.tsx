import { choicesQuery } from "@/lib/api/queries";
import { Answer } from "../answer";
import { Grain } from "../category";
import { Choice } from "../choice";
import { SEGMENTS_CLASSES } from "../segments";
import { Choices } from "./field";

type CategoryFieldProps = {
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
};

/** 登録されているカテゴリから 1 つを選ぶ。 */
export function CategoryField({ value, onChange, error }: CategoryFieldProps) {
  return (
    // API は「入力してください」と答えるが、ここは、書く欄ではなく選ぶところである
    <Choices label="カテゴリ" error={error && (value ? error : "選んでください")}>
      <Answer query={choicesQuery()}>
        {(choices) =>
          choices ? (
            <div className={SEGMENTS_CLASSES}>
              {choices.categories.map(({ name }) => (
                <Choice
                  key={name}
                  name="category"
                  value={name}
                  checked={name === value}
                  onChange={() => onChange(name)}
                  className="basis-2/5"
                >
                  {/* 縦に並んだ粒の位置を、名前の長さによらずそろえる */}
                  <span className="flex w-full items-center gap-2">
                    <Grain category={name} className="size-2.25" />
                    {name}
                  </span>
                </Choice>
              ))}
            </div>
          ) : (
            <p className="text-ui text-ink-faint">カテゴリを読み込んでいます…</p>
          )
        }
      </Answer>
    </Choices>
  );
}
