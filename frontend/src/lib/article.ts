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

/**
 * 「主題: 副題」の形の題名を 2 つに分ける。副題がなければ、主題だけを返す。
 *
 * 時刻や `std::vector` を分けないように、半角のコロンは、空白が続くときだけ区切りとして扱う。
 */
export function splitTitle(title: string): [main: string, sub?: string] {
  const [, main, sub] = /^(.+?)(?::\s+|：\s*)(\S.*)$/.exec(title) ?? [];
  return main && sub ? [main, sub] : [title];
}
