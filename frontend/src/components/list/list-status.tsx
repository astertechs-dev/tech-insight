import type { Listing } from "@/lib/api/queries";
import { chosenFilters } from "@/lib/conditions";

/**
 * 何件のうち、どこを見せているかを伝える。
 *
 * 件数が同じものを選び直しても、選べたことが読み上げで分かるように、絞り込みも一緒に伝える。
 */
export function ListStatus({ articles }: { articles: Listing | undefined }) {
  return (
    <p role="status" className="mt-4 text-ui text-ink-faint">
      {articles ? (
        <>
          <span className="sr-only">{describeFilters(articles)}</span>
          {describeRange(articles)}
        </>
      ) : (
        "記事を読み込んでいます…"
      )}
    </p>
  );
}

function describeFilters({ conditions }: Listing): string {
  const names = chosenFilters(conditions).map(({ name }) => name);
  return names.length > 0 ? `${names.join("、")} で絞り込んでいます。` : "";
}

function describeRange({ items, total, page, per_page, conditions }: Listing): string {
  const order = conditions.sort === "newest" ? "新しい順" : "古い順";
  const first = (page - 1) * per_page + 1;
  const [count, from, to] = [total, first, first + items.length - 1].map((n) =>
    n.toLocaleString("ja-JP"),
  );

  if (total === 0) {
    const filtered = chosenFilters(conditions).length > 0;
    return filtered ? "条件に合う記事はありません。" : "記事はまだありません。";
  }
  if (items.length === 0) return "このページに記事はありません。";
  if (items.length === total) return `${count} 件を、${order}に並べています`;
  return `${count} 件のうち、${order}に ${from}〜${to} 件目`;
}
