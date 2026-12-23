/** 本文と、その中で選んでいるところ。何も選んでいなければ、`start` と `end` は同じになる */
export type Selected = { text: string; start: number; end: number };

/** `from` から `to` までを `insert` に置き換えて、そのあと `start` から `end` までを選ぶ */
export type Edit = { from: number; to: number; insert: string; start: number; end: number };

/** ボタン 1 つの働き。もう一度押すと、元に戻る。 */
export type Tool = (selected: Selected) => Edit;

export const heading = prefixWith("## ", /^#{1,6} /);
export const list = prefixWith("- ", /^[-*+] /);
export const quote = prefixWith("> ", /^> ?/);
export const bold = wrapWith("**");

/** 1 行の中なら「`」で挟み、行をまたぐか、何もない行なら「```」の行で挟む。 */
export const code: Tool = (selected) => {
  const { text, start, end } = selected;
  const { from, to } = wholeLines(selected);
  const fenced = text.slice(start, end).includes("\n") || text.slice(from, to).trim() === "";
  return fenced ? wrap({ text, start: from, end: to }, "```\n", "\n```") : wrap(selected, "`");
};

/** 続けて行き先を貼り付けられるように、「url」を選んでおく。文字を選んでいなければ、先に文字を書く。 */
export const link: Tool = ({ text, start, end }) => {
  const label = text.slice(start, end);
  const url = start + `[${label}](`.length;
  return {
    from: start,
    to: end,
    insert: `[${label}](url)`,
    ...(label ? { start: url, end: url + "url".length } : { start: start + 1, end: start + 1 }),
  };
};

function wrapWith(mark: string): Tool {
  return ({ text, start, end }) => {
    // 印の内側に空白があると、印として読まれない
    const [, before = "", after = ""] = /^(\s*).*?(\s*)$/s.exec(text.slice(start, end)) ?? [];
    return wrap({ text, start: start + before.length, end: end - after.length }, mark);
  };
}

/** 選んでいるところを、`open` と `close` で挟む。もう挟まれていれば、外す。 */
function wrap({ text, start, end }: Selected, open: string, close = open): Edit {
  const inner = text.slice(start, end);
  const from = start - open.length;
  const to = end + close.length;
  const wrapped = from >= 0 && text.slice(from, to) === open + inner + close;
  return wrapped
    ? { from, to, insert: inner, start: from, end: from + inner.length }
    : {
        from: start,
        to: end,
        insert: open + inner + close,
        start: start + open.length,
        end: end + open.length,
      };
}

/** 選んでいる行の先頭に `mark` を付ける。どの行にも `marks` が付いていれば、外す。 */
function prefixWith(mark: string, marks: RegExp): Tool {
  return (selected) => {
    const { text, start, end } = selected;
    const { from, to } = wholeLines(selected);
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

/** 選んでいるところを含む、行の始めから終わりまで */
function wholeLines({ text, start, end }: Selected) {
  const from = text.slice(0, start).lastIndexOf("\n") + 1;
  const next = text.indexOf("\n", end);
  return { from, to: next < 0 ? text.length : next };
}
