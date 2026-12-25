import { useEffect, useEffectEvent, useRef } from "react";
import type { Conditions } from "@/lib/conditions";
import { Choice } from "../choice";

const MODES = [
  ["semantic", "意味で探す"],
  ["keyword", "キーワード"],
] as const;

type ModeSwitchProps = {
  mode: Conditions["mode"];
  /** 選んだあとに呼ぶ */
  onChoose: (mode: Conditions["mode"]) => void;
};

/** 探し方を選ぶラジオボタン。フォームと一緒に送れるので、JavaScript が動く前でも選べる。 */
export function ModeSwitch({ mode, onChoose }: ModeSwitchProps) {
  const modes = useRef<HTMLFieldSetElement>(null);
  const chosen = () =>
    modes.current?.querySelector<HTMLInputElement>("input:checked")?.value === "keyword"
      ? "keyword"
      : "semantic";
  const catchUp = useEffectEvent(() => {
    if (chosen() !== mode) onChoose(chosen());
  });
  // JavaScript が動く前に選んでいたら、動き出したところで、選んだことにする。
  // Next.js が URL の変化を見始めるのは、この部品の準備ができた後なので、そこまで待つ
  useEffect(() => {
    const timer = setTimeout(() => catchUp());
    return () => clearTimeout(timer);
  }, []);

  // 「戻る」などで条件が変わったら、選んであるものも合わせる
  const shown = useRef(mode);
  useEffect(() => {
    if (shown.current === mode) return;
    shown.current = mode;
    modes.current!.querySelector<HTMLInputElement>(`[value="${mode}"]`)!.checked = true;
  }, [mode]);

  return (
    // onChange は使わない。あとから選び直したものを、React が変わっていないと数えて、呼ばないことがある
    <fieldset
      ref={modes}
      onInput={() => onChoose(chosen())}
      className="flex min-w-0 flex-wrap gap-1 text-ui text-ink-faint"
    >
      <legend className="sr-only">探し方</legend>
      {MODES.map(([value, name]) => (
        <Choice key={value} name="mode" value={value} defaultChecked={value === mode}>
          {name}
        </Choice>
      ))}
    </fieldset>
  );
}
