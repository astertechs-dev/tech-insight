/** 一覧に並べる記事の条件。URL に残すので、再読み込みや共有をしても、「戻る」でも同じ一覧になる。 */
export type Conditions = {
  sort: "newest" | "oldest";
  page: number;
};

/** API が受け付ける、いちばん後ろのページ */
const LAST_PAGE = 100_000;

/** URL の条件を読む。読めない値は、指定がないものとして扱う。 */
export function parseConditions(params: Record<string, string | string[] | undefined>): Conditions {
  // 同じ名前が並んでいたら、最後の値を使う
  const read = (name: string) => [params[name]].flat().at(-1);
  const page = Number(read("page"));

  return {
    sort: read("sort") === "oldest" ? "oldest" : "newest",
    page: Number.isInteger(page) && page >= 1 && page <= LAST_PAGE ? page : 1,
  };
}

/** 条件を URL にする。はじめから決まっている値は省く。 */
export function toHref({ sort, page }: Conditions): string {
  const params = new URLSearchParams();
  if (sort !== "newest") params.set("sort", sort);
  if (page !== 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `/?${query}` : "/";
}
