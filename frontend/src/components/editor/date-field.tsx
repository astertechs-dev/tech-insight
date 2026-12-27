import { forDateField } from "@/lib/article";
import { Choice } from "../choice";
import { SEGMENTS_CLASSES } from "../segments";
import { Choices, Field, INPUT_CLASSES } from "./field";

type DateFieldProps = {
  /** 選ばずに、公開したときの日時にもできるか */
  optional: boolean;
  /** 選んでいなければ `undefined` */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  error: string | undefined;
};

/** 記事に付ける公開日時。新しい記事では、たいてい公開したときのままでよいので、選ぶまでは、日時の欄を出さない。 */
export function DateField({ optional, value, onChange, error }: DateFieldProps) {
  const chosen = value !== undefined;
  const field = (
    <Field
      label={optional ? "選んだ日時" : "公開日時"}
      labelHidden={optional}
      hint={optional ? "日本時間。先の日時でも、すぐに公開されます。" : "日本時間"}
      error={error && (value ? error : "日時を選んでください")}
    >
      {(control) => (
        <input
          {...control}
          name="published_at"
          type="datetime-local"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value)}
          className={`text-field ${INPUT_CLASSES}`}
        />
      )}
    </Field>
  );
  if (!optional) return field;

  return (
    <Choices label="公開日時" preset>
      <div className={SEGMENTS_CLASSES}>
        <Choice name="date" checked={!chosen} onChange={() => onChange(undefined)}>
          公開したとき
        </Choice>
        <Choice name="date" checked={chosen} onChange={() => onChange(forDateField(new Date()))}>
          選ぶ
        </Choice>
      </div>
      {chosen && <div className="mt-2">{field}</div>}
    </Choices>
  );
}
