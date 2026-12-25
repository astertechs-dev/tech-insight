import { askHref, type Conditions } from "@/lib/conditions";
import { OptionLinks } from "../option-links";

const METHODS = [
  ["semantic", "意味"],
  ["keyword", "キーワード"],
] as const;

type MethodLinksProps = {
  conditions: Conditions;
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 同じ質問のまま、探し方を変えるリンク。 */
export function MethodLinks({ conditions, onChoose }: MethodLinksProps) {
  return (
    <OptionLinks
      label="探し方"
      options={METHODS}
      chosen={conditions.mode}
      hrefOf={(mode) => askHref(conditions, { mode })}
      onChoose={onChoose}
    />
  );
}
