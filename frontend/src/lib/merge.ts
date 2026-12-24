import type { ArticleUpdate } from "./api/schema";
import { type Base, type Draft, draftOf, FIELDS, isSame, type Place, type Written } from "./draft";
import { combine, type Hunk, hunksOf, type Lines, linesOf, pick } from "./lines";

/** 公開した記事の書きかけ */
export type Edited = Required<Written>;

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
  const versions = { mine: draft, ...originOf(base, theirs), theirs };
  const merged: Edited = { draft: { ...draft }, base: { article, unsettled: [] } };
  for (const field of FIELDS) {
    if (draft[field] === theirs[field]) continue;
    // 送っていれば、そのときに、どちらにするかを選び終えている
    const places = base.sent ? [] : placesIn(base, field);
    const [text, unsettled] = mergeField(field, versions, places);
    merged.draft[field] = text;
    append(merged.base.unsettled, unsettled);
  }
  return merged;
}

/** ほかの人が直す前の内容と、送ったものに返事がなければ、そうだったかもしれない、もう 1 つの内容 */
type Origin = { before: Draft; other: Draft };

function originOf({ article, sent }: Base, latest: Draft): Origin {
  const old = draftOf(article);
  if (!sent) return { before: old, other: old };
  return isSaved(sent, old, latest) ? { before: sent, other: old } : { before: old, other: sent };
}

/**
 * 送ったものに返事がないとき、保存できていたかを、今の記事から推し量る。
 *
 * 保存できていれば、加えた行が残り、消した行はない。その後でほかの人が直していることもあるので、多いほうに決める。
 */
function isSaved(sent: Draft, old: Draft, latest: Draft): boolean {
  if (isSame(sent, latest)) return true;
  const [before, after, now] = [linesIn(old), linesIn(sent), linesIn(latest)];
  const added = [...after].filter((line) => !before.has(line));
  const removed = [...before].filter((line) => !after.has(line));
  const left = (lines: string[]) => lines.filter((line) => now.has(line)).length;
  return left(added) >= left(removed) && (left(added) > 0 || removed.length > 0);
}

/** どこかの項目にある行。空の行は、どこにでもあるので除く */
const linesIn = (draft: Draft) =>
  new Set(FIELDS.flatMap((field) => linesOf(draft[field])).filter((line) => line.trim()));

function mergeField(
  field: keyof Draft,
  versions: Origin & { mine: Draft; theirs: Draft },
  unsettled: Place[],
): [text: string, unsettled: Place[]] {
  const mine = linesOf(versions.mine[field]);
  const before = linesOf(versions.before[field]);
  const other = linesOf(versions.other[field]);
  const theirs = linesOf(versions.theirs[field]);
  const reads = (lines: string[], at: Lines) => read(field, pick(lines, at));

  const known = unsettled.map((place) => ({ from: place.theirs, to: place.mine }));
  const changes = combine(
    {
      mine: hunksOf(before, mine, known),
      other: hunksOf(before, other),
      theirs: hunksOf(before, theirs),
    },
    // 隣り合うところも、まとめて見せる。同じところに書き足していると、どちらが先かは決められない
    (one, next) => next.from.start <= one.from.end,
  );
  const replacements = changes
    .filter(({ by, known }) => by.has("theirs") || known)
    .map(({ from, to, by, known }) => {
      const [ours, latest] = [reads(mine, to.mine), reads(theirs, to.theirs)];
      const old = known ? undefined : reads(before, from);
      // 保存できていたかを見誤っても、送った変更は消さない。どちらの内容からも直していないときだけ、今の記事に合わせる
      const untouched =
        (ours === old && reads(other, to.other) === old) || (ours === latest && !by.has("mine")); // 空の行だけが違う
      return {
        ...to,
        text: untouched ? pick(theirs, to.theirs) : pick(mine, to.mine),
        settled: untouched || latest === ours || latest === old,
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
