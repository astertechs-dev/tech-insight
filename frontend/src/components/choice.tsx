import type { ComponentProps } from "react";
import { SEGMENT_CLASSES } from "./segments";

type ChoiceProps = Omit<ComponentProps<"input">, "type">;

/** `SEGMENTS_CLASSES` の中に並べるラジオボタン。ボタンは透明にして、名前の上に重ねる。 */
export function Choice({ className = "", children, ...props }: ChoiceProps) {
  return (
    <label className={`group relative grow ${className}`}>
      <input
        type="radio"
        // 見えるのは、現在地の枠だけになる
        className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-control"
        {...props}
      />
      <span
        // 薄くすると、ボタンより手前に描かれる。押している途中で、押しているものが変わらないように、名前は押せなくする
        className={`pointer-events-none ${SEGMENT_CLASSES} group-hover:text-ink peer-active:opacity-60`}
      >
        {children}
      </span>
    </label>
  );
}
