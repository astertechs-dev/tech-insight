import type { ArticleUpdate } from "./api/schema";
import {
  type Base,
  type Draft,
  draftOf,
  FIELDS,
  type Place,
  toUpdate,
  type Written,
} from "./draft";
import { combine, type Hunk, hunksOf, type Lines, linesOf, pick } from "./lines";

/** 公開した記事の書きかけ */
export type Edited = Written & Required<Pick<Written, "base">>;

/** ぶつかったところと、2 人の書いた行 */
export type Clash = { place: Place; mine: string[]; theirs: string[] };

/**
 * 書きかけを、今の記事に合わせる。項目ごと、行ごとに比べて、違うところの変更はどちらも残す。
 *
 * 同じところを違うように直していたら、自分の変更を残し、その場所を `unsettled` で答える。
 * まだ選んでいないところは、何が書いてあっても、記事がまた変わっても、`unsettled` に残す。
 *
 * もとにした記事より新しくなければ、何も変えない。
 */
export function merge({ draft, base }: Edited, article: ArticleUpdate): Edited {
  if (article.version <= base.article.version) return { draft, base };
  const theirs = draftOf(article);
  const origins = originsOf(base, article);
  const merged: Edited = { draft: { ...draft }, base: { article, unsettled: [] } };
  for (const field of FIELDS) {
    if (draft[field] === theirs[field]) continue;
    const [text, unsettled] = mergeField(
      field,
      origins.map((origin) => linesOf(origin[field])),
      linesOf(draft[field]),
      linesOf(theirs[field]),
      placesIn(base, field),
    );
    merged.draft[field] = text;
    append(merged.base.unsettled, unsettled);
  }
  return merged;
}

/** 2 人が直す前の内容。どちらだったのかが分からなければ、ありえるものをすべて答える。 */
function originsOf({ article, sent }: Base, latest: ArticleUpdate): Draft[] {
  if (!sent) return [draftOf(article)];
  // 送ったものと同じ内容なら、保存できていて、ほかの人の変更はない
  if (!toUpdate(sent, { article: latest, unsettled: [] })) return [draftOf(latest)];
  // 版は、内容が変わるたびに 1 つ進む。1 つしか進んでいないのに、送ったものと違うなら、変えたのは、ほかの人である
  if (latest.version === article.version + 1) return [draftOf(article)];
  return [sent, draftOf(article)];
}

function mergeField(
  field: keyof Draft,
  origins: string[][],
  mine: string[],
  theirs: string[],
  unsettled: Place[],
): [text: string, unsettled: Place[]] {
  const reads = (lines: string[], at: Lines) => read(field, pick(lines, at));
  const known = unsettled.map((place) => ({ from: place.theirs, to: place.mine }));
  const views = origins.map((before) =>
    combine(
      { mine: hunksOf(before, mine, known), theirs: hunksOf(before, theirs) },
      // 隣り合うところも、まとめて見せる。同じところに書き足していると、どちらが先かは決められない
      (one, next) => next.from.start <= one.from.end,
    ).map((change) => ({
      ...change,
      at: JSON.stringify(change.to),
      old: change.known ? undefined : reads(before, change.from),
      ours: reads(mine, change.to.mine),
      latest: reads(theirs, change.to.theirs),
    })),
  );
  // 直す前の内容が分からなければ、どの内容から直していたとしても、自分は直していないところだけを、今の記事に合わせる
  const untouched = views.map(
    (changes) => new Set(changes.filter(({ old, ours }) => ours === old).map(({ at }) => at)),
  );
  const [changes = []] = views;
  const replacements = changes
    .filter(({ by, known }) => by.has("theirs") || known)
    .map(({ to, by, at, old, ours, latest }) => {
      const adopted =
        untouched.every((places) => places.has(at)) || (ours === latest && !by.has("mine")); // 空の行だけが違う
      return {
        ...to,
        text: adopted ? pick(theirs, to.theirs) : pick(mine, to.mine),
        settled: adopted || latest === ours || latest === old,
      };
    });
  return replace(field, mine, replacements);
}

/** 書き直したものを受け取り、まだ選んでいないところの場所を、それに合わせて動かす。 */
export function rewrite({ draft: before, base }: Edited, draft: Draft): Edited {
  const article = draftOf(base.article);
  const unsettled = FIELDS.flatMap((field) => {
    const places = placesIn(base, field);
    if (!places.length || draft[field] === before[field]) return places;
    if (draft[field] === article[field]) return [];
    return follow(
      field,
      places,
      linesOf(before[field]),
      linesOf(draft[field]),
      linesOf(article[field]),
    );
  });
  return { draft, base: { ...base, unsettled } };
}

/** 動いた後の場所を答える。今の記事と同じ内容になったところは、もうぶつからないので除く。 */
function follow(
  field: keyof Draft,
  places: Place[],
  before: string[],
  mine: string[],
  theirs: string[],
): Place[] {
  // すぐ上や下に書き足したものは、含めない。自分が消したところに書いたものは、消したものの代わりとみなす
  const isErased = ({ from, known }: Hunk) => known && from.start === from.end;
  const known = places.map((place) => ({ from: place.mine, to: place.theirs }));
  const changes = combine(
    { mine: hunksOf(before, mine), theirs: hunksOf(before, theirs, known) },
    (one, next) =>
      next.from.start < one.from.end ||
      (next.from.start === one.from.end && (isErased(one) || isErased(next))),
  );
  return changes
    .filter(({ known }) => known)
    .map(({ to }) => ({ field, ...to }))
    .filter((at) => read(field, pick(mine, at.mine)) !== read(field, pick(theirs, at.theirs)));
}

/** 比べるために、行の並びを読む。同じように読めれば、同じ内容とみなす。 */
function read(field: keyof Draft, lines: string[]): string {
  return field === "content"
    ? lines.filter((line) => line.trim()).join("\n") // 空の行だけの違いは、並べても見分けられない
    : lines.join("\n").trim(); // 前後の空白は、API が取り除く
}

/** ぶつかったところの、2 人の書いた行を答える。 */
export function clashesIn({ draft, base }: Edited): Clash[] {
  const article = draftOf(base.article);
  return FIELDS.flatMap((field) => {
    const [mine, theirs] = [linesOf(draft[field]), linesOf(article[field])];
    return placesIn(base, field).map((place) => ({
      place,
      mine: pick(mine, place.mine),
      theirs: pick(theirs, place.theirs),
    }));
  });
}

/** ぶつかったところを、選んだ内容に置き換えて、もうぶつからないようにする。 */
export function settle(
  { draft, base }: Edited,
  settled: Clash[],
  choose: (clash: Clash) => string[],
): Edited {
  const chosen = new Map(settled.map((clash) => [clash.place, choose(clash)]));
  const next: Edited = { draft: { ...draft }, base: { ...base, unsettled: [] } };
  for (const field of new Set(base.unsettled.map((place) => place.field))) {
    const mine = linesOf(draft[field]);
    const [text, unsettled] = replace(
      field,
      mine,
      placesIn(base, field).map((place) => ({
        ...place,
        text: chosen.get(place) ?? pick(mine, place.mine),
        settled: chosen.has(place),
      })),
    );
    next.draft[field] = text;
    append(next.base.unsettled, unsettled);
  }
  return next;
}

type Replacement = Pick<Place, "mine" | "theirs"> & {
  /** `mine` の行の代わりに置く行 */
  text: string[];
  /** もう、ぶつかっていないか */
  settled: boolean;
};

/** 行を順に置き換える。まだぶつかっているところの、置き換えた後の場所も答える。 */
function replace(
  field: keyof Draft,
  lines: string[],
  replacements: Replacement[],
): [text: string, unsettled: Place[]] {
  const replaced: string[] = [];
  const unsettled: Place[] = [];
  let copied = 0; // `lines` の何行目まで写したか
  for (const { mine, theirs, text, settled } of replacements) {
    append(replaced, lines.slice(copied, mine.start));
    const start = replaced.length;
    append(replaced, text);
    if (!settled) unsettled.push({ field, mine: { start, end: replaced.length }, theirs });
    copied = mine.end;
  }
  append(replaced, lines.slice(copied));
  return [replaced.join("\n"), unsettled];
}

const placesIn = ({ unsettled }: Edited["base"], field: keyof Draft) =>
  unsettled.filter((place) => place.field === field);

/** `push(...items)` では、とても多いと失敗する。 */
function append<T>(target: T[], items: T[]) {
  for (const item of items) target.push(item);
}
