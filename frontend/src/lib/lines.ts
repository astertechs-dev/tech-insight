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

/** `before` の `position` 文字目が、`after` の何文字目に当たるかを答える。その行が変わっていれば、近くにする。 */
export function positionAfter(before: string, after: string, position: number): number {
  const above = linesOf(before.slice(0, position));
  const [line, column] = [above.length - 1, above.at(-1)!.length];
  const lines = linesOf(after);
  const hunk = hunksOf(linesOf(before), lines)
    .filter(({ from }) => from.start <= line)
    .at(-1);
  const moved = hunk ? Math.max(line + hunk.to.end - hunk.from.end, hunk.to.start) : line;
  return [...lines.slice(0, moved), lines[moved]?.slice(0, column)].join("\n").length;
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

/** 同じ文章から作った、いくつかの版のうち、どれかが違うところ */
export type Change<Version extends string> = {
  /** 元の文章の行 */
  from: Lines;
  /** それぞれの版の、どの行に当たるか */
  to: Record<Version, Lines>;
  /** 元の文章と違う版 */
  by: Set<Version>;
  /** 前から分かっていたところを含むか */
  known: boolean;
};

/**
 * 同じ文章から作った、いくつかの版を並べて、どれかが違うところを、順に答える。
 *
 * @param joins 別の版の、直したところどうしを、1 つにまとめるか。`one` は、`next` より前から始まる
 */
export function combine<Version extends string>(
  versions: Record<Version, Hunk[]>,
  joins: (one: Hunk, next: Hunk) => boolean,
): Change<Version>[] {
  const names = Object.keys(versions) as Version[];
  const hunks = names.flatMap((name) => versions[name].map((hunk) => ({ ...hunk, name })));
  hunks.sort((one, next) => one.from.start - next.from.start || one.from.end - next.from.end);

  const changes: Change<Version>[] = [];
  const last: Partial<Record<Version, Hunk>> = {};
  /** 元の文章の行が、その版では、何行後ろにあるか */
  const shiftIn = (name: Version) => (last[name] ? last[name].to.end - last[name].from.end : 0);
  for (const hunk of hunks) {
    const { from, name } = hunk;
    if (!names.some((other) => other !== name && last[other] && joins(last[other], hunk))) {
      const to = names.map((each) => [each, move(from, shiftIn(each))]);
      changes.push({
        from: { ...from },
        to: Object.fromEntries(to) as Record<Version, Lines>,
        by: new Set(),
        known: false,
      });
    }
    last[name] = hunk;

    const change = changes.at(-1)!;
    change.from.end = Math.max(change.from.end, from.end);
    for (const each of names) change.to[each].end = change.from.end + shiftIn(each);
    change.by.add(name);
    change.known ||= hunk.known;
  }
  return changes;
}
