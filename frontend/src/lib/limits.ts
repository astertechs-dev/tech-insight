import { type Draft, received } from "./draft";

/** 書ける長さ。決まりは API にある。同じであることは、テストで確かめる */
export const MAX_LENGTHS: Partial<Record<keyof Draft, number>> = {
  title: 200,
  content: 100_000,
  author: 100,
};

/** 長すぎるなら、そのことを、今の長さと一緒に伝える。長さは、API と同じように数える。 */
export function tooLong(field: keyof Draft, value = ""): string | undefined {
  const most = MAX_LENGTHS[field];
  // `length` は、絵文字を 2 文字と数える。それでも収まるなら、数え直さない
  if (most === undefined || value.length <= most) return undefined;
  const length = [...received(field, value)!].length;
  if (length <= most) return undefined;
  const [limit, now] = [most, length].map((count) => count.toLocaleString("ja-JP"));
  return `${limit} 文字以内で入力してください。今は ${now} 文字です。`;
}
