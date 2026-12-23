import type { Listing, Ranking } from "@/lib/api/queries";
import { chosenFilters } from "@/lib/conditions";
import { verdictOn } from "../search/verdict";

/**
 * 何件のうち、どこを見せているかを伝える。
 *
 * 目で見て分かることも、読み上げでは伝わらないので、質問への答えと絞り込みを一緒に読み上げる。
 */
export function ListStatus({ articles }: { articles: Listing | Ranking | undefined }) {
  // 質問したときは、答えが同じことを伝えるので、目には見せない。答えで分からないのは、ページが後ろすぎることだけ
  const hidden =
    articles?.kind === "ranking" && (articles.items.length > 0 || articles.total === 0);

  return (
    <p role="status" className={hidden ? "sr-only" : "mt-4 text-ui text-ink-faint"}>
      {articles ? (
        <>
          <span className="sr-only">
            {/* 次の質問の答えが同じ文になっても、変わったことが伝わるように、質問も入れる */}
            {articles.kind === "ranking" && `「${articles.conditions.q}」への答えです。`}
            {describeFilters(articles)}
            {articles.kind === "ranking" && `${verdictOn(articles)}。`}
          </span>
          {describeRange(articles)}
        </>
      ) : (
        "記事を読み込んでいます…"
      )}
    </p>
  );
}

function describeFilters({ conditions }: Listing | Ranking): string {
  const names = chosenFilters(conditions).map(({ name }) => name);
  return names.length > 0 ? `${names.join("、")} で絞り込んでいます。` : "";
}

function describeRange(articles: Listing | Ranking): string {
  const { items, total, page, per_page, conditions } = articles;
  if (items.length === 0 && total > 0) return "このページに記事はありません。";
  // 質問したときは、1 件もなければ答えで分かる。準備が進んで件数が変わるたびに、読み上げることもしない
  if (articles.kind === "ranking" && (total === 0 || articles.pending > 0)) return "";
  if (total === 0) {
    const filtered = chosenFilters(conditions).length > 0;
    return filtered ? "条件に合う記事はありません。" : "記事はまだありません。";
  }

  const order = conditions.q ? "近い順" : conditions.sort === "newest" ? "新しい順" : "古い順";
  const first = (page - 1) * per_page + 1;
  const [count, from, to] = [total, first, first + items.length - 1].map((n) =>
    n.toLocaleString("ja-JP"),
  );

  if (items.length === total) return `${count} 件を、${order}に並べています`;
  return `${count} 件のうち、${order}に ${from}〜${to} 件目`;
}
