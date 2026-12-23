import type { TextPart } from "./api/schema";

const PARTS = new Intl.DateTimeFormat("en-US", {
  // どこから見ても、サーバーで表示しても、同じ日付になるようにする
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

/** 公開した日を、日本時間で答える。例: `{ month: "2025 年 9 月", day: "9/27", date: "2025/9/27" }` */
export function publishedOn(publishedAt: string): { month: string; day: string; date: string } {
  const parts = PARTS.formatToParts(new Date(publishedAt));
  const [year, month, day] = (["year", "month", "day"] as const).map(
    (type) => parts.find((part) => part.type === type)?.value,
  );
  return {
    month: `${year} 年 ${month} 月`,
    day: `${month}/${day}`,
    date: `${year}/${month}/${day}`,
  };
}

/** 日付と時刻の欄に入れる形の、日本時間の日時を答える。例: `2026-01-31T09:00` */
export function forDateField(date: Date): string {
  const jst = new Date(date.getTime() + 9 * 60 * 60_000);
  return jst.toISOString().slice(0, 16);
}

/** そのままの文章か、目立たせるところを区切った文章 */
export type MarkedText = string | TextPart[];

/** 目立たせるところと、そうでないところに区切る。 */
export function partsOf(text: MarkedText): TextPart[] {
  return typeof text === "string" ? [{ text, matched: false }] : text;
}

/**
 * 文章の言語を答える。`lang` に渡すと、読み上げるソフトが、その言語の発音で読む。
 *
 * 記事は日本語か英語で書かれるとみなす。かなも漢字もなければ、英語とする。
 */
export function languageOf(text: MarkedText): "ja" | "en" {
  const letters = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
  return partsOf(text).some(({ text }) => letters.test(text)) ? "ja" : "en";
}

/**
 * 「主題: 副題」の形の題名を、目立たせるところを保ったまま、2 つに分ける。副題がなければ、主題だけを返す。
 *
 * 時刻や `std::vector` を分けないように、半角のコロンは、空白が続くときだけ区切りとして扱う。
 */
export function splitTitle(title: MarkedText): [main: TextPart[], sub?: TextPart[]] {
  const parts = partsOf(title);
  const text = parts.map(({ text }) => text).join("");
  const [, main, sub] = /^(.+?)(?::\s+|：\s*)(\S.*)$/.exec(text) ?? [];
  if (!main || !sub) return [parts];
  return [cut(parts, 0, main.length), cut(parts, text.length - sub.length, text.length)];
}

/** 文章の `from` 文字目から `to` 文字目の手前までを取り出す。 */
function cut(parts: TextPart[], from: number, to: number): TextPart[] {
  let start = 0;
  return parts.flatMap(({ text, matched }) => {
    const piece = text.slice(Math.max(0, from - start), Math.max(0, to - start));
    start += text.length;
    return piece ? [{ text: piece, matched }] : [];
  });
}
