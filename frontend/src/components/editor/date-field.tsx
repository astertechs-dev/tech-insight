import { forDateField } from "@/lib/article";
import { Choice } from "../choice";
import { SEGMENTS_CLASSES } from "../segments";
import { Choices, Field, INPUT_CLASSES } from "./field";

type DateFieldProps = {
  /** なければ、公開したときの日時になる */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  error: string | undefined;
};

/** 記事に付ける公開日時。たいていは公開したときのままでよいので、選ぶまでは、日時の欄を出さない。 */
export function DateField({ value, onChange, error }: DateFieldProps) {
  const chosen = value !== undefined;
  return (
    <Choices label="公開日時">
      <div className={SEGMENTS_CLASSES}>
        <Choice name="date" checked={!chosen} onChange={() => onChange(undefined)}>
          公開したとき
        </Choice>
        <Choice name="date" checked={chosen} onChange={() => onChange(forDateField(new Date()))}>
          選ぶ
        </Choice>
      </div>
      {chosen && (
        <div className="mt-2">
          <Field
            label="選んだ日時"
            labelHidden
            hint="日本時間。先の日時でも、すぐに公開されます。"
            error={error && (value ? error : "日時を選んでください")}
          >
            {(control) => (
              <input
                {...control}
                type="datetime-local"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className={`text-field ${INPUT_CLASSES}`}
              />
            )}
          </Field>
        </div>
      )}
    </Choices>
  );
}
