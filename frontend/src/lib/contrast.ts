import { diffComm } from "node-diff3";
import type { TextPart } from "./api/schema";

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
