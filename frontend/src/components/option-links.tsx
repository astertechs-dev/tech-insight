import { OPTION_CLASSES } from "./segments";
import { SwitchLink } from "./switch-link";

type OptionLinksProps<T extends string> = {
  /** 何を選ぶのか */
  label: string;
  options: readonly (readonly [value: T, name: string])[];
  chosen: T;
  hrefOf: (value: T) => string;
  /** 選んだあとに呼ぶ */
  onChoose?: () => void;
};

/** 見出しのそばに置く、いくつかから 1 つを選ぶ小さなリンク。 */
export function OptionLinks<T extends string>({
  label,
  options,
  chosen,
  hrefOf,
  onChoose,
}: OptionLinksProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 text-ui">
      {options.map(([value, name]) => (
        <SwitchLink
          key={value}
          href={hrefOf(value)}
          onClick={onChoose}
          aria-current={value === chosen ? "true" : undefined}
          className={OPTION_CLASSES}
        >
          {name}
        </SwitchLink>
      ))}
    </div>
  );
}
