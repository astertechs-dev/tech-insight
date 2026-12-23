import { useEffect, useEffectEvent, useRef } from "react";
import type { Conditions } from "@/lib/conditions";
import { Choice } from "../choice";
import { SEGMENTS_CLASSES } from "../segments";

const MODES = [
  ["semantic", "意味"],
  ["keyword", "キーワード"],
] as const;

type ModeSwitchProps = {
  mode: Conditions["mode"];
  /** 選んだあとに呼ぶ */
  onChoose: () => void;
};

/** 探し方を選ぶラジオボタン。フォームと一緒に送れるので、JavaScript が動く前でも選べる。 */
export function ModeSwitch({ mode, onChoose }: ModeSwitchProps) {
  const modes = useRef<HTMLFieldSetElement>(null);
  const catchUp = useEffectEvent(() => {
    if (!modes.current?.querySelector(`[value="${mode}"]:checked`)) onChoose();
  });
  // JavaScript が動く前に選んでいたら、動き出したところで、選んだことにする。
  // Next.js が URL の変化を見始めるのは、この部品の準備ができた後なので、そこまで待つ
  useEffect(() => {
    const timer = setTimeout(() => catchUp());
    return () => clearTimeout(timer);
  }, []);

  return (
    // onChange は使わない。フォームを元に戻したあとに押しても、React が変わっていないと数えて、呼ばないことがある
    <fieldset ref={modes} onInput={onChoose} className={`min-w-0 grow ${SEGMENTS_CLASSES}`}>
      <legend className="sr-only">探し方</legend>
      {MODES.map(([value, name]) => (
        <Choice key={value} name="mode" value={value} defaultChecked={value === mode}>
          {name}
        </Choice>
      ))}
    </fieldset>
  );
}
