import { useEffect, useRef, useState } from "react";
import { ArticleBody } from "../reader/article-body";
import { isHeavy } from "../reader/heavy";
import { follow } from "./follow";

type PreviewProps = {
  text: string;
  /** 本文の、書いているところの行 */
  line: number;
  /** 見えているか。隠れている間は、送れない */
  shown: boolean;
};

/** 書いている本文の、読む人からの見え方。書いているところが、いつも見えるようにする。 */
export function Preview({ text, line, shown }: PreviewProps) {
  const pane = useRef<HTMLDivElement>(null);
  // 組み立てている間は、文字を打っても出てこない。長い本文では、手が止まるまで長めに待つ
  const settled = useSettled(text, isHeavy(text) ? 500 : 100);

  useEffect(() => {
    if (pane.current) follow(pane.current, line);
  }, [settled, line, shown]);

  return (
    <div
      ref={pane}
      role="region"
      aria-label="読む人からの見え方"
      tabIndex={0} // マウスがなくても、縦に送れるようにする
      className="absolute inset-0 scrollbar-thin overflow-y-auto px-5 py-4"
    >
      {!settled && (
        <p className="text-ui text-ink-faint">
          書いたものが、記事を読む画面と同じ形で、ここに出ます。
        </p>
      )}
      {/* 書き始める前から置いて、表示する部品を読み込んでおく */}
      <ArticleBody text={settled} />
    </div>
  );
}

/** `value` が `wait` ミリ秒の間変わらなかったら、それを答える。それまでは、前のものを答える。 */
function useSettled<T>(value: T, wait: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return settled;
}
