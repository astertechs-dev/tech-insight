import { diffComm, diffIndices } from "node-diff3";
import type { TextPart } from "./api/schema";
import { type Draft, FIELDS } from "./draft";

/** 同じところを、ほかの人と違うように直したところ */
export type Clash = {
  field: keyof Draft;
  /** 自分が直した行と、`draft` の何行目からか。0 から数える */
  mine: string[];
  line: number;
  /** 今の記事の行 */
  theirs: string[];
  /** 直す前の行と、`base` の何行目からか */
  before: string[];
  baseLine: number;
};

export type Merged = {
  draft: Draft;
  /** ぶつかっているところは、直す前のまま。ほかは、今の記事と同じ */
  base: Draft;
  clashes: Clash[];
};

/**
 * 同じ記事への、2 人の変更を合わせる。項目ごと、行ごとに比べて、違うところの変更はどちらも残す。
 *
 * 同じところを違うように直していたら、自分の変更を残し、どちらの内容も `clashes` で答える。
 *
 * @param mine 自分が書いたもの
 * @param base 書き始めたときの記事
 * @param theirs 今の記事
 */
export function merge(mine: Draft, base: Draft, theirs: Draft): Merged {
  return mergeFields(mine, base, theirs, false);
}

/**
 * `merge` で合わせた後に書き足したものを、同じ記事と、もう一度比べる。書いたものは変えない。
 *
 * `base` と今の記事が違うところは、まだどちらにするかを選んでいない。
 * 直す前の内容に書き戻してあっても、保存すればほかの人の変更を消すので、ぶつかったままとみなす。
 */
export function compare(draft: Draft, base: Draft, theirs: Draft): Merged {
  return mergeFields(draft, base, theirs, true);
}

function mergeFields(mine: Draft, base: Draft, theirs: Draft, met: boolean): Merged {
  const merged: Merged = { draft: { ...mine }, base: { ...theirs }, clashes: [] };
  for (const field of FIELDS) {
    if (base[field] === theirs[field]) continue;
    const [draft, rest, clashes] = mergeText(
      field,
      mine[field] ?? "",
      base[field] ?? "",
      theirs[field] ?? "",
      met,
    );
    merged.draft[field] = draft;
    merged.base[field] = rest;
    for (const clash of clashes) merged.clashes.push({ field, ...clash });
  }
  return merged;
}

type MergedText = [draft: string, base: string, clashes: Omit<Clash, "field">[]];

/** @param met もう合わせたことのある内容か。そうなら、書いたものを変えない */
function mergeText(
  field: keyof Draft,
  mine: string,
  base: string,
  theirs: string,
  met: boolean,
): MergedText {
  if (mine === theirs) return [mine, theirs, []];

  const [written, current] = [mine.split("\n"), theirs.split("\n")];
  const draft: string[] = [];
  const rest: string[] = [];
  const clashes: MergedText[2] = [];
  let [writtenLine, currentLine] = [0, 0]; // どこまで写したか
  for (const change of changesTo(base.split("\n"), written, current)) {
    const { mine, before, theirs } = change;
    append(draft, written.slice(writtenLine, change.mineLine));
    append(rest, current.slice(currentLine, change.theirsLine));
    writtenLine = change.mineLine + mine.length;
    currentLine = change.theirsLine + theirs.length;

    const [mineSays, beforeSays, theirsSays] = [mine, before, theirs].map(
      field === "content" ? withoutBlankLines : trimmed,
    );
    const untouched = !met && mineSays === beforeSays;
    const settled = untouched || mineSays === theirsSays || beforeSays === theirsSays;
    if (!settled) {
      clashes.push({ mine, line: draft.length, theirs, before, baseLine: rest.length });
    }
    append(draft, untouched ? theirs : mine);
    append(rest, settled ? theirs : before);
  }
  append(draft, written.slice(writtenLine));
  append(rest, current.slice(currentLine));
  return [draft.join("\n"), rest.join("\n"), clashes];
}

/** 空の行だけの違いは、並べても見分けられないので、比べない。 */
const withoutBlankLines = (lines: string[]) => lines.filter((line) => line.trim()).join("\n");

/** 前後の空白は、API が取り除くので、比べない。 */
const trimmed = (lines: string[]) => lines.join("\n").trim();

/** `push(...lines)` では、行がとても多いと失敗する。 */
function append(target: string[], lines: string[]) {
  for (const line of lines) target.push(line);
}

type Side = "mine" | "theirs";

/** ほかの人が直したところを、順に答える。自分が直したところと、重なるか隣り合えば、1 つにまとめる。 */
function changesTo(before: string[], mine: string[], theirs: string[]) {
  const hunksOf = (side: Side, lines: string[]) =>
    diffIndices(before, lines).map(({ buffer1: [start, count], buffer2: [from, length] }) => {
      const end = start + count;
      return { side, start, end, shift: from + length - end };
    });
  const hunks = [...hunksOf("mine", mine), ...hunksOf("theirs", theirs)];
  hunks.sort((one, other) => one.start - other.start);

  // `before` の行が、それぞれの中で、何行後ろにあるか
  type Shift = Record<Side, number>;
  let shift: Shift = { mine: 0, theirs: 0 };
  const changes: { sides: Side[]; start: number; end: number; from: Shift; to: Shift }[] = [];
  for (const { side, start, end, shift: next } of hunks) {
    let last = changes.at(-1);
    if (!last || start > last.end) {
      last = { sides: [], start, end, from: shift, to: shift };
      changes.push(last);
    }
    shift = { ...shift, [side]: next };
    last.sides.push(side);
    last.end = Math.max(last.end, end);
    last.to = shift;
  }
  return changes
    .filter(({ sides }) => sides.includes("theirs"))
    .map(({ start, end, from, to }) => ({
      before: before.slice(start, end),
      mine: mine.slice(start + from.mine, end + to.mine),
      mineLine: start + from.mine,
      theirs: theirs.slice(start + from.theirs, end + to.theirs),
      theirsLine: start + from.theirs,
    }));
}

/** ぶつかったところを、選んだ内容に置き換えて、もうぶつからないようにする。 */
export function settle(
  merged: Merged,
  settled: Clash[],
  choose: (clash: Clash) => string[],
): Omit<Merged, "clashes"> {
  const { draft, base } = { draft: { ...merged.draft }, base: { ...merged.base } };
  for (const field of new Set(settled.map(({ field }) => field))) {
    const clashes = settled.filter((clash) => clash.field === field);
    draft[field] = replaceLines(
      draft[field],
      clashes.map((clash) => ({
        from: clash.line,
        count: clash.mine.length,
        lines: choose(clash),
      })),
    );
    base[field] = replaceLines(
      base[field],
      clashes.map(({ baseLine, before, theirs }) => ({
        from: baseLine,
        count: before.length,
        lines: theirs,
      })),
    );
  }
  return { draft, base };
}

function replaceLines(
  text = "",
  replacements: { from: number; count: number; lines: string[] }[],
): string {
  const before = text.split("\n");
  const after: string[][] = [];
  let used = 0;
  for (const { from, count, lines } of replacements) {
    after.push(before.slice(used, from), lines);
    used = from + count;
  }
  after.push(before.slice(used));
  return after.flat().join("\n");
}

/** 比べるときの区切り。英語は語ごとに、日本語は、ひらがな、カタカナ、漢字の続きごとに区切る */
const WORDS =
  /[\p{Script=Latin}\p{N}_]+|[\p{Script=Hiragana}ー]+|[\p{Script=Katakana}ー]+|\p{Script=Han}+|./gsu;

/** 2 つの文章の、違うところを目立たせる。 */
export function contrast(one: string, other: string): [one: TextPart[], other: TextPart[]] {
  const runs = diffComm(one.match(WORDS) ?? [], other.match(WORDS) ?? []);
  const partsOf = (side: "buffer1" | "buffer2") =>
    runs.flatMap(({ common, [side]: changed }) => {
      const text = (common ?? changed)!.join("");
      return text ? [{ text, matched: !common }] : [];
    });
  return [partsOf("buffer1"), partsOf("buffer2")];
}
