import type { Articles } from "@/lib/api/queries";
import { chosenFilters } from "@/lib/conditions";
import { verdictOn } from "../search/verdict";

/**
 * 何件のうち、どこを見せているかを伝える。
 *
 * 目で見て分かることも、読み上げでは伝わらないので、探した結果の答えと絞り込みを一緒に読み上げる。
 */
export function ListStatus({ articles }: { articles: Articles | undefined }) {
  // 探したときは、答えが同じことを伝えるので、目には見せない。答えで分からないのは、ページが後ろすぎることだけ
  const found = articles && articles.kind !== "listing" ? articles : undefined;
  const hidden = found && (found.items.length > 0 || found.total === 0);

  return (
    <p role="status" className={hidden ? "sr-only" : "mt-4 text-ui text-ink-faint"}>
      {articles ? (
        <>
          <span className="sr-only">
            {/* 次に探した答えが同じ文になっても、変わったことが伝わるように、探したものも入れる */}
            {found && `「${found.conditions.q}」への答えです。`}
            {describeFilters(articles)}
            {found && `${verdictOn(found)}。`}
          </span>
          {describeRange(articles)}
        </>
      ) : (
        "記事を読み込んでいます…"
      )}
    </p>
  );
}

function describeFilters({ conditions }: Articles): string {
  const names = chosenFilters(conditions).map(({ name }) => name);
  return names.length > 0 ? `${names.join("、")} で絞り込んでいます。` : "";
}

function describeRange(articles: Articles): string {
  const { items, total, page, per_page, conditions } = articles;
  if (items.length === 0 && total > 0) return "このページに記事はありません。";
  // 準備が進んで件数が変わるたびに、読み上げることはしない
  if (articles.kind === "ranking" && articles.pending > 0) return "";
  if (total === 0) {
    if (articles.kind !== "listing") return ""; // 答えで分かる
    const filtered = chosenFilters(conditions).length > 0;
    return filtered ? "条件に合う記事はありません。" : "記事はまだありません。";
  }

  const order = {
    listing: conditions.sort === "newest" ? "新しい順" : "古い順",
    ranking: "近い順",
    matches: "題名に含む記事から順",
  }[articles.kind];
  const first = (page - 1) * per_page + 1;
  const [count, from, to] = [total, first, first + items.length - 1].map((n) =>
    n.toLocaleString("ja-JP"),
  );

  if (items.length === total) return `${count} 件を、${order}に並べています`;
  return `${count} 件のうち、${order}に ${from}〜${to} 件目`;
}
