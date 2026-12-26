import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { choicesQuery } from "@/lib/api/queries";
import { Field, INPUT_CLASSES } from "./field";

type AuthorFieldProps = {
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
};

/** 著者の名前を書く欄。これまでの著者を候補に出す。候補が届かなくても、書くことはできる。 */
export function AuthorField({ value, onChange, error }: AuthorFieldProps) {
  const { data } = useQuery(choicesQuery());
  const [writing, setWriting] = useState(false);
  const [composing, setComposing] = useState(false);
  const id = useId();
  const names = data?.authors.map(({ name }) => name);
  // 変換している間の読みがなは、名前ではない
  const isNew = names !== undefined && !composing && isNewName(value.trim(), names, writing);
  return (
    <Field label="著者" note={isNew && !error ? "新しい著者です" : undefined} error={error}>
      {(control) => (
        <>
          <input
            {...control}
            name="author"
            list={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setWriting(true)}
            onBlur={() => setWriting(false)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            className={`text-field ${INPUT_CLASSES}`}
          />
          <datalist id={id}>
            {names?.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </>
      )}
    </Field>
  );
}

/** これまでにない名前か。書いている間は、候補のどれかの途中かもしれないので、どれにも当てはまらなくなるまで待つ。 */
function isNewName(name: string, names: string[], writing: boolean): boolean {
  if (!name || names.includes(name)) return false;
  const part = name.toLowerCase();
  return !writing || !names.some((other) => other.toLowerCase().includes(part));
}
