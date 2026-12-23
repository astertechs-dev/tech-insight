/** 最後のページ。1 件もなければ 0 */
export function lastPageOf({ total, per_page }: { total: number; per_page: number }): number {
  return Math.ceil(total / per_page);
}

/**
 * 移動先として見せるページを答える。最初、今の前後、最後だけを残し、飛ばしたところは `"skip"` にする。
 *
 * 例: 50 ページのうち 5 ページ目なら、1 … 4 5 6 … 50
 */
export function pagesToShow(current: number, last: number): (number | "skip")[] {
  const shown = [1, current - 1, current, current + 1, last]
    .filter((page) => page >= 1 && page <= last)
    .sort((a, b) => a - b);

  return [...new Set(shown)].flatMap((page, i, pages) => {
    const skipped = page - (pages[i - 1] ?? 0) - 1;
    if (skipped === 0) return [page];
    // 1 ページだけなら、飛ばさずに見せても幅は変わらない
    return [skipped === 1 ? page - 1 : "skip", page];
  });
}
