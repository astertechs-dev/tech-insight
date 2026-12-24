import { diffIndices } from "node-diff3";

/** 行の範囲。`start` 行目から、`end` 行目の前まで。0 から数える */
export type Lines = { start: number; end: number };

/** 直したところ。`from` の行が、`to` の行に変わった */
export type Hunk = {
  from: Lines;
  to: Lines;
  /** 比べて見つけたのではなく、前から分かっていたものか */
  known: boolean;
};

type Difference = Pick<Hunk, "from" | "to">;

export const linesOf = (text = "") => text.split("\n");

export const pick = (lines: string[], { start, end }: Lines) => lines.slice(start, end);

const move = ({ start, end }: Lines, by: number): Lines => ({ start: start + by, end: end + by });

/**
 * `before` を `after` に直したところを、順に答える。
 *
 * @param known もう分かっているところ。その前後だけを比べる
 */
export function hunksOf(before: string[], after: string[], known: Difference[] = []): Hunk[] {
  const hunks: Hunk[] = [];
  let [from, to] = [0, 0]; // それぞれの、何行目まで比べたか
  const compareUpTo = (fromEnd: number, toEnd: number) => {
    const found = differences(before.slice(from, fromEnd), after.slice(to, toEnd));
    for (const difference of found) {
      hunks.push({ from: move(difference.from, from), to: move(difference.to, to), known: false });
    }
  };
  for (const difference of known) {
    compareUpTo(difference.from.start, difference.to.start);
    hunks.push({ ...difference, known: true });
    [from, to] = [difference.from.end, difference.to.end];
  }
  compareUpTo(before.length, after.length);
  return hunks;
}

/**
 * 空の行はどれも同じなので、そのまま比べると、空の行どうしが合うように、内容のある行がずれることがある。
 * はじめは、すぐ上にある内容のある行と組にして見分け、違うところの中だけを、そのまま比べ直す。
 */
function differences(before: string[], after: string[]): Difference[] {
  return compare(withAbove(before), withAbove(after)).flatMap(({ from, to }) => {
    const [old, now] = [pick(before, from), pick(after, to)];
    // 後ろから合わせておくと、いくつかの段落を 1 つにまとめたときに、まとめた段落のすべてが 1 か所になる
    while (old.length && old.at(-1) === now.at(-1)) {
      old.pop();
      now.pop();
    }
    return compare(old, now).map((inner) => ({
      from: move(inner.from, from.start),
      to: move(inner.to, to.start),
    }));
  });
}

function withAbove(lines: string[]): string[] {
  let above = "";
  return lines.map((line) => {
    if (!line.trim()) return `${above}\n${line}`;
    above = line.slice(0, 100); // 長い行の下に空の行が続いても、全体が大きくなりすぎないようにする
    return line;
  });
}

function compare(before: string[], after: string[]): Difference[] {
  return diffIndices(before, after).map(({ buffer1: [from, count], buffer2: [to, length] }) => ({
    from: { start: from, end: from + count },
    to: { start: to, end: to + length },
  }));
}

/** 同じ文章を、2 人が直したところ。`from` の行が、それぞれの、どの行に当たるか */
export type Change = {
  from: Lines;
  mine: Lines;
  theirs: Lines;
  byThem: boolean;
  /** 前から分かっていたところを含むか */
  known: boolean;
};

/**
 * 同じ文章を、2 人が直したところを、順に答える。
 *
 * @param joins 2 人のそれぞれが直したところを、1 つにまとめるか。`one` は、`next` より前から始まる
 */
export function combine(
  mine: Hunk[],
  theirs: Hunk[],
  joins: (one: Hunk, next: Hunk) => boolean,
): Change[] {
  const hunks = [
    ...mine.map((hunk) => ({ ...hunk, side: "mine" as const, other: "theirs" as const })),
    ...theirs.map((hunk) => ({ ...hunk, side: "theirs" as const, other: "mine" as const })),
  ];
  hunks.sort((one, next) => one.from.start - next.from.start || one.from.end - next.from.end);

  const changes: Change[] = [];
  const last: { mine?: Hunk; theirs?: Hunk } = {};
  const shift = { mine: 0, theirs: 0 }; // 直す前の行が、それぞれの中で、何行後ろにあるか
  for (const hunk of hunks) {
    const { from, to, side, other } = hunk;
    if (!last[other] || !joins(last[other], hunk)) {
      changes.push({
        from: { ...from },
        mine: move(from, shift.mine),
        theirs: move(from, shift.theirs),
        byThem: false,
        known: false,
      });
    }
    last[side] = hunk;
    shift[side] = to.end - from.end;

    const change = changes.at(-1)!;
    change.from.end = Math.max(change.from.end, from.end);
    change.mine.end = change.from.end + shift.mine;
    change.theirs.end = change.from.end + shift.theirs;
    change.byThem ||= side === "theirs";
    change.known ||= hunk.known;
  }
  return changes;
}
