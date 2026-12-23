import { type MarkedText, partsOf } from "@/lib/article";

/** 文章を、一致したところを目立たせて見せる。背景の色だけでは気づきにくいので、線も引く。 */
export function Marked({ text }: { text: MarkedText }) {
  return partsOf(text).map(({ text, matched }, i) =>
    matched ? (
      <mark key={i} className="border-b-2 border-mark-line bg-mark text-ink">
        {text}
      </mark>
    ) : (
      text
    ),
  );
}
