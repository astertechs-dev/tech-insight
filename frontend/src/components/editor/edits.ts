/** 本文と、その中で選んでいるところ。何も選んでいなければ、`start` と `end` は同じになる */
export type Selected = { text: string; start: number; end: number };

/** `from` から `to` までを `insert` に置き換えて、そのあと `start` から `end` までを選ぶ */
export type Edit = { from: number; to: number; insert: string; start: number; end: number };

/** ボタン 1 つの働き。もう一度押すと、元に戻る。 */
export type Tool = (selected: Selected) => Edit;

export const heading = prefixWith("## ", /^#{1,6} /);
export const list = prefixWith("- ", /^[-*+] /);
export const quote = prefixWith("> ", /^> ?/);
export const bold: Tool = (selected) => toggle(trim(selected), "**");

/** コードの始まりか終わりの行。「```」のあとにも「`」があれば、文の中のコードになる */
const FENCE_LINE = /^`{3,}[^`\n]*$/gm;

/** 1 行の中なら「`」で挟み、改行まで選んでいるか、何もない行なら「```」の行で挟む。 */
export const code: Tool = (selected) => {
  const { text, start, end } = selected;
  const lines = wholeLines(selected);
  const fence = ["```\n", "\n```"] as const;
  // 前にある「```」の行が偶数なら、すぐ前のものは、別のコードの終わり
  const opened = (text.slice(0, lines.start).match(FENCE_LINE) ?? []).length % 2 === 1;
  if (opened && isWrapped(lines, ...fence)) return unwrap(lines, ...fence);
  const fenced =
    text.slice(start, end).includes("\n") || text.slice(lines.start, lines.end).trim() === "";
  return fenced ? wrap(lines, ...fence) : toggle(selected, "`");
};

/** 画像ではないリンク。行き先の中に、`Go_(言語)` のようなかっこがあってもよい */
const LINK = /(?<!!)\[([^[\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/g;

/** 続けて行き先を貼り付けられるように、「url」を選んでおく。文字を選んでいなければ、先に文字を書く。 */
export const link: Tool = (selected) => {
  const { text, start, end } = trim(selected);
  const around = [...text.matchAll(LINK)].find(
    ({ index, 0: linked }) => index < start && end < index + linked.length,
  );
  if (around) {
    const { index, 0: linked, 1: label = "" } = around;
    const [from, to] = [index, index + linked.length];
    return { from, to, insert: label, start: from, end: from + label.length };
  }
  const label = text.slice(start, end);
  const url = start + `[${label}](`.length;
  return {
    from: start,
    to: end,
    insert: `[${label}](url)`,
    ...(label ? { start: url, end: url + "url".length } : { start: start + 1, end: start + 1 }),
  };
};

/** 両端の空白と改行を除く。印の内側にあると、印として読まれない。 */
function trim({ text, start, end }: Selected): Selected {
  const rest = text.slice(start, end).trimStart();
  const from = end - rest.length;
  return { text, start: from, end: from + rest.trimEnd().length };
}

/** 選んでいるところを `mark` で挟む。もう挟まれていれば、外す。 */
function toggle(selected: Selected, mark: string): Edit {
  const change = isWrapped(selected, mark, mark) ? unwrap : wrap;
  return change(selected, mark, mark);
}

function wrap({ text, start, end }: Selected, open: string, close: string): Edit {
  return {
    from: start,
    to: end,
    insert: open + text.slice(start, end) + close,
    start: start + open.length,
    end: end + open.length,
  };
}

function unwrap({ text, start, end }: Selected, open: string, close: string): Edit {
  return {
    from: start - open.length,
    to: end + close.length,
    insert: text.slice(start, end),
    start: start - open.length,
    end: end - open.length,
  };
}

function isWrapped({ text, start, end }: Selected, open: string, close: string): boolean {
  return text.endsWith(open, start) && text.startsWith(close, end);
}

/** 選んでいる行の先頭に `mark` を付ける。どの行にも `marks` が付いていれば、外す。 */
function prefixWith(mark: string, marks: RegExp): Tool {
  return (selected) => {
    const { text, start, end } = selected;
    const { start: from, end: to } = wholeLines(selected);
    const lines = text.slice(from, to).split("\n");
    const marked = lines.every((line) => marks.test(line));
    const changed = lines.map((line) => (marked ? "" : mark) + line.replace(marks, ""));
    const insert = changed.join("\n");
    // 選んでいた文字を、選んだままにする
    const shift = changed[0]!.length - lines[0]!.length;
    return {
      from,
      to,
      insert,
      start: Math.max(from, start + shift),
      end: Math.max(from, from + insert.length - (to - end)),
    };
  };
}

/** 選んでいるところを、行の始めから終わりまで広げる。 */
function wholeLines({ text, start, end }: Selected): Selected {
  // 行をまるごと選ぶと、終わりは次の行の先頭になる。その行は含めない
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const next = text.indexOf("\n", last);
  return {
    text,
    start: text.slice(0, start).lastIndexOf("\n") + 1,
    end: next < 0 ? text.length : next,
  };
}
