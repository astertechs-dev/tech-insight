import { Field, INPUT_CLASSES } from "./field";

type TitleFieldProps = {
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
};

/** 題名を書く欄。長くても全体が見えるように、折り返して高くなる。改行は書けない。 */
export function TitleField({ value, onChange, error }: TitleFieldProps) {
  return (
    <Field label="タイトル" error={error}>
      {(control) => (
        <div className="grid grid-cols-1">
          <textarea
            {...control}
            name="title"
            rows={1}
            value={value}
            onChange={(event) => onChange(event.target.value.replace(/[\r\n]+/g, ""))}
            onKeyDown={(event) => {
              // Ctrl キーか ⌘ キーと一緒に押したときは、送るボタンの近道になる
              if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) event.preventDefault();
            }}
            className={`col-start-1 row-start-1 h-full resize-none overflow-hidden text-heading ${INPUT_CLASSES}`}
          />
          {/* 同じ文字を、同じ幅と枠で、見えないように置き、欄をその高さに合わせる */}
          <span
            aria-hidden
            className="invisible col-start-1 row-start-1 px-3 py-1.5 text-heading wrap-anywhere whitespace-pre-wrap inset-ring"
          >
            {value}&#8203;
          </span>
        </div>
      )}
    </Field>
  );
}
