import { diff3Merge, diffComm } from "node-diff3";
import type { TextPart } from "./api/schema";
import { type Draft, EMPTY_DRAFT } from "./draft";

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
 * 続きを書くときは、答えた `draft` と `base` を残す。もう合わせたところが、またぶつかることはない。
 *
 * @param mine 自分が書いたもの
 * @param base 書き始めたときの記事
 * @param theirs 今の記事
 */
export function merge(mine: Draft, base: Draft, theirs: Draft): Merged {
  const merged: Merged = { draft: { ...theirs }, base: { ...theirs }, clashes: [] };
  for (const field of Object.keys(EMPTY_DRAFT) as (keyof Draft)[]) {
    const [draft, rest, clashes] = mergeText(
      mine[field] ?? "",
      base[field] ?? "",
      theirs[field] ?? "",
    );
    merged.draft[field] = draft;
    merged.base[field] = rest;
    for (const clash of clashes) merged.clashes.push({ field, ...clash });
  }
  return merged;
}

type MergedText = [draft: string, base: string, clashes: Omit<Clash, "field">[]];

function mergeText(mine: string, base: string, theirs: string): MergedText {
  if (mine === base || mine === theirs) return [theirs, theirs, []];
  if (theirs === base) return [mine, base, []];

  const current = theirs.split("\n");
  const draft: string[][] = [];
  const rest: string[][] = [];
  const clashes: MergedText[2] = [];
  let line = 0;
  let baseLine = 0;
  let used = 0; // current のうち、rest に移した行の数
  for (const { ok, conflict } of diff3Merge(mine.split("\n"), base.split("\n"), current)) {
    if (conflict) {
      const { a: mine, b: theirs, bIndex, o: before } = conflict;
      baseLine += bIndex - used;
      clashes.push({ mine, line, theirs, before, baseLine });
      rest.push(current.slice(used, bIndex), before);
      baseLine += before.length;
      used = bIndex + theirs.length;
    }
    const lines = ok ?? conflict.a;
    draft.push(lines);
    line += lines.length;
  }
  rest.push(current.slice(used));
  return [draft.flat().join("\n"), rest.flat().join("\n"), clashes];
}

/** ぶつかったところを、選んだ内容に置き換えて、もうぶつからないようにする。 */
export function settle(
  merged: Merged,
  settled: Clash[],
  choose: (clash: Clash) => string[],
): Omit<Merged, "clashes"> {
  // 後ろから置き換えると、前にあるところの行の番号が変わらない
  return settled.reduceRight<Omit<Merged, "clashes">>(({ draft, base }, clash) => {
    const { field, mine, line, theirs, before, baseLine } = clash;
    return {
      draft: replaceLines(draft, field, line, mine.length, choose(clash)),
      base: replaceLines(base, field, baseLine, before.length, theirs),
    };
  }, merged);
}

function replaceLines(
  draft: Draft,
  field: keyof Draft,
  from: number,
  count: number,
  replacement: string[],
): Draft {
  const lines = (draft[field] ?? "").split("\n");
  const replaced = [...lines.slice(0, from), ...replacement, ...lines.slice(from + count)];
  return { ...draft, [field]: replaced.join("\n") };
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
