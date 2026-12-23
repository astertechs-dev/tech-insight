/** 上下の端の、見えていても読みにくい幅 */
const EDGE = 40;

/** 本文の `position` 文字目が、何行目のどこにあるかを答える。例: 2 行目のまん中なら 2.5 */
export function lineAt(text: string, position: number): number {
  const above = text.slice(0, position).split("\n");
  const before = above.at(-1)!.length;
  const after = text.slice(position).split("\n", 1)[0]!.length;
  return above.length + before / (before + after + 1); // 行の終わりでも、次の行にはしない
}

/**
 * 仕上がりの中で、本文のその行にあたるところが見えていなければ、見えるところまで送る。
 *
 * 見えていれば動かさない。1 文字書くたびに動くと、読みにくいためである。
 */
export function follow(pane: HTMLElement, line: number) {
  const place = placeOf(pane, line);
  if (place === undefined) return;
  const { top, bottom, height } = pane.getBoundingClientRect();
  if (place < top + EDGE || place > bottom - EDGE) pane.scrollTop += place - top - height / 3;
}

/** その行にあたるところの、画面の上からの高さ。段落やコードの途中なら、行の数から割り出す。 */
function placeOf(pane: HTMLElement, line: number): number | undefined {
  let found: { block: HTMLElement; first: number } | undefined;
  for (const block of pane.querySelectorAll<HTMLElement>("[data-first-line]")) {
    const first = Number(block.dataset.firstLine);
    // 脚注は、書いた場所と違って最後に並ぶ。並んだ順ではなく、行の番号で選ぶ
    if (first <= line && first >= (found?.first ?? 0)) found = { block, first };
  }
  if (!found) return undefined;

  const { top, height } = found.block.getBoundingClientRect();
  const lines = Number(found.block.dataset.lastLine) - found.first + 1;
  return top + height * Math.min((line - found.first) / lines, 1);
}
