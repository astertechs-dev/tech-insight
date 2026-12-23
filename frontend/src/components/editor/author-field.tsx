import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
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
  const id = useId();
  return (
    <Field label="著者" error={error}>
      {(control) => (
        <>
          <input
            {...control}
            list={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={`text-field ${INPUT_CLASSES}`}
          />
          <datalist id={id}>
            {data?.authors.map(({ name }) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </>
      )}
    </Field>
  );
}
