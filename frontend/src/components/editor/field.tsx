import { CircleAlert } from "lucide-react";
import { type ReactNode, useId } from "react";

/** 書き込む欄の見た目。文字の大きさは、欄ごとに決める */
export const INPUT_CLASSES =
  "block min-h-control w-full rounded-control bg-panel px-3 py-1.5 inset-ring inset-ring-line-strong focus:outline-hidden focus:inset-ring-2 focus:inset-ring-focus aria-[invalid=true]:not-focus:inset-ring-danger";

const LABEL_CLASSES = "mb-2 block text-ui font-bold";

type FieldProps = {
  label: string;
  /** すぐ上に同じ名前が見えているときに、読み上げだけで伝える */
  labelHidden?: boolean;
  /** 書く前に知っておいてほしいこと */
  hint?: string;
  /** 直してほしいこと */
  error: string | undefined;
  /** 欄に付ける属性を受け取って、欄を描く */
  children: (control: ControlProps) => ReactNode;
};

type ControlProps = {
  id: string;
  required: true;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
};

/** 名前と、直してほしいことを添えた欄。 */
export function Field({ label, labelHidden, hint, error, children }: FieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelHidden ? "sr-only" : LABEL_CLASSES}>
        {label}
      </label>
      {children({
        id,
        required: true,
        // 省くと、まだ書いていない欄を、間違いとして読み上げるブラウザーがある
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? `${id}-error` : hint && `${id}-hint`,
      })}
      {error ? (
        <Mistake id={`${id}-error`} className="mt-1.5">
          {error}
        </Mistake>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-data break-keep text-ink-faint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

type ChoicesProps = Pick<FieldProps, "label"> & {
  error?: string;
  children: ReactNode;
};

/** 名前と、直してほしいことを添えた、ラジオボタンの組。 */
export function Choices({ label, error, children }: ChoicesProps) {
  const id = useId();
  return (
    <fieldset
      role="radiogroup"
      aria-required
      aria-invalid={Boolean(error)}
      aria-describedby={error && id}
      className="min-w-0"
    >
      <legend className={LABEL_CLASSES}>{label}</legend>
      {children}
      {error && (
        <Mistake id={id} className="mt-1.5">
          {error}
        </Mistake>
      )}
    </fieldset>
  );
}

type MistakeProps = {
  /** 欄の `aria-describedby` で指す */
  id: string;
  className?: string;
  children: ReactNode;
};

/** 欄のそばに出す、直してほしいこと。 */
export function Mistake({ id, className = "", children }: MistakeProps) {
  return (
    <p id={id} className={`flex gap-1.5 text-data text-danger ${className}`}>
      <CircleAlert size={15} aria-hidden className="mt-0.5 flex-none" />
      {children}
    </p>
  );
}
