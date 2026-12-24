/** 並べる記事の条件。URL に残すので、再読み込みや共有をしても、「戻る」でも同じ画面になる。 */
export type Conditions = {
  /** 探したいこと。あれば、`sort` を使わずに、`mode` で決まる順に並べる */
  q?: string;
  /** `q` に内容の近い記事を探すか、`q` の語を含む記事を探すか */
  mode: "semantic" | "keyword";
  category?: string;
  author?: string;
  /** 公開した年 */
  year?: number;
  sort: "newest" | "oldest";
  page: number;
  /** 一覧の横に開いている記事の番号 */
  article?: number;
};

/** 探したいことに書ける長さ。API が受け付ける長さと同じ */
export const QUESTION_MAX_LENGTH = 200;

/** URL の条件を読む。API が受け付けない値は、指定がないものとして扱う。 */
export function parseConditions(params: Record<string, string | string[] | undefined>): Conditions {
  // 同じ名前が並んでいたら、最後の値を使う
  const read = (name: string) => [params[name]].flat().at(-1);
  const readText = (name: string, maxLength: number) => {
    const text = read(name)?.trim();
    // API と同じように数える。length だと、𠮷 のような文字を 2 字と数えてしまう
    const length = [...(text ?? "")].length;
    return length > 0 && length <= maxLength && !text?.includes("\0") ? text : undefined;
  };
  const readInteger = (name: string, min: number, max: number) => {
    const value = Number(read(name));
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
  };

  return {
    q: readText("q", QUESTION_MAX_LENGTH),
    mode: read("mode") === "keyword" ? "keyword" : "semantic",
    category: readText("category", 50),
    author: readText("author", 100),
    year: readInteger("year", 1970, 2099),
    sort: read("sort") === "oldest" ? "oldest" : "newest",
    page: readInteger("page", 1, 100_000) ?? 1,
  };
}

/** 記事の画面の URL なら、開いている記事の番号を答える。 */
export function articleIn(pathname: string | null): number | undefined {
  const [, id] = /^\/articles\/([1-9]\d{0,14})$/.exec(pathname ?? "") ?? [];
  return id ? Number(id) : undefined;
}

/**
 * 条件の一部を変えた URL を作る。はじめから決まっている値は省く。
 *
 * 並ぶ記事が変わるときは、最初のページに戻る。記事を開いたり閉じたりするだけなら、ページを変えない。
 */
export function hrefWith(conditions: Conditions, changes: Partial<Conditions>): string {
  const next = {
    ...conditions,
    page: "article" in changes ? conditions.page : 1,
    ...changes,
  };
  return (next.article ? `/articles/${next.article}` : "/") + searchOf(next);
}

/** 開いている記事を編集する画面の URL。条件も残すので、終えると、同じ一覧の横に戻れる。 */
export function editHref(conditions: Conditions): string {
  return `/articles/${conditions.article}/edit${searchOf(conditions)}`;
}

function searchOf({ q, mode, category, author, year, sort, page }: Conditions): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (mode !== "semantic") params.set("mode", mode);
  if (category) params.set("category", category);
  if (author) params.set("author", author);
  if (year) params.set("year", String(year));
  if (sort !== "newest" && !q) params.set("sort", sort);
  if (page !== 1) params.set("page", String(page));

  const query = params.toString();
  return query && `?${query}`;
}

/** 並べた記事の呼び名 */
export function listName({ q, mode, sort }: Conditions): string {
  if (q) return mode === "semantic" ? `「${q}」に近い記事` : `「${q}」を含む記事`;
  return sort === "newest" ? "新しい記事" : "古い記事";
}

const FILTERS = ["category", "author", "year"] as const;

/** 条件のうち、並べる記事を絞り込むもの */
export type Filter = (typeof FILTERS)[number];

/** 絞り込みをすべて外す変更 */
export const NO_FILTERS = { category: undefined, author: undefined, year: undefined };

/** 絞り込みの値を、画面に出す形にする。 */
export function filterName(filter: Filter, value: string | number): string {
  return filter === "year" ? `${value} 年` : `${value}`;
}

/** 質問も絞り込みもなく、すべての記事を見渡しているか */
export function isWhole(conditions: Conditions): boolean {
  return !conditions.q && chosenFilters(conditions).length === 0;
}

/** 選んでいる絞り込みを答える。 */
export function chosenFilters(conditions: Conditions): { filter: Filter; name: string }[] {
  return FILTERS.flatMap((filter) => {
    const value = conditions[filter];
    return value ? [{ filter, name: filterName(filter, value) }] : [];
  });
}
