import { expect, it } from "vitest";
import type { ArticleUpdate } from "./api/schema";
import { draftOf } from "./draft";
import { clashesIn, type Edited, merge, rewrite } from "./merge";

/** `limit` より小さい整数を、でたらめに答える。いつも同じ順に出るので、失敗しても、同じ編集を試せる */
function randomFrom(seed: number) {
  return (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };
}

const linesIn = (text: string) => text.split("\n").filter(Boolean);

it("2 人が何度書き直しても、だれの変更も、知らせずに消えない", () => {
  const random = randomFrom(38);
  let [clashed, unanswered] = [0, 0];
  for (let i = 0; i < 1_000; i++) {
    let written = 0;
    /** 本文の何か所かを書き直す。どの行も違う内容なので、だれが書いたどの行かを、後から見分けられる */
    const retouch = (text: string, name: string) => {
      const lines = text.split("\n");
      for (let times = random(3); times >= 0; times--) {
        const added = Array.from({ length: random(4) }, () =>
          random(3) ? `${name} ${written++}` : "",
        );
        lines.splice(random(lines.length + 1), random(4), ...added);
      }
      return lines.join("\n");
    };

    let article: ArticleUpdate = {
      title: "題名",
      content: Array.from({ length: 9 }, (_, i) => (i % 2 ? "" : `段落 ${i}`)).join("\n"),
      author: "Sato",
      category: "DevOps",
      published_at: "2026-01-31T00:00:00Z",
      version: 1,
    };
    let edited: Edited = { draft: draftOf(article), base: { article, unsettled: [] } };
    for (let turn = 0; turn < 5; turn++) {
      // ときどき、保存しようとして、返事が届かない。保存は、できていることも、できていないこともある
      const sent = !random(4);
      if (sent) {
        const { draft, base } = edited;
        if (random(2)) {
          article = { ...article, content: draft.content, version: article.version + 1 };
        }
        edited = { draft, base: { ...base, sent: draft } };
        unanswered++;
      }
      edited = rewrite(edited, {
        ...edited.draft,
        content: retouch(edited.draft.content, "自分"),
      });
      const before = {
        text: linesIn(edited.draft.content),
        article: linesIn(edited.base.article.content),
        clashes: clashesIn(edited),
      };
      const old = linesIn(article.content);
      article = {
        ...article,
        content: retouch(article.content, "ほかの人"),
        version: article.version + 1,
      };
      edited = merge(edited, article);

      const clashes = clashesIn(edited);
      clashed += clashes.length;
      const text = linesIn(edited.draft.content);
      const shown = clashes.flatMap(({ theirs }) => theirs);
      const latest = linesIn(article.content);

      // 自分が書いて、まだ保存していない行は、欄に残る
      const mine = before.text.filter((line) => line.startsWith("自分") && !old.includes(line));
      expect(text).toEqual(expect.arrayContaining(mine));
      // 自分が消した行は、欄に戻らない
      expect(text.filter((line) => old.includes(line) && !before.text.includes(line))).toEqual([]);
      // ほかの人が加えた行と、まだ選んでいなかった行は、欄に入るか、ぶつかったところに出る
      const undecided = sent ? [] : before.clashes.flatMap(({ theirs }) => theirs);
      const news = latest.filter((line) => !old.includes(line) || undecided.includes(line));
      expect([...text, ...shown]).toEqual(expect.arrayContaining(news));
      // ほかの人が消した行が、欄に残っていれば、ぶつかったところに出る。
      // 自分が加えた行は、返事がないまますべて消されると、保存できていないのと見分けられないので、除く
      const left = before.article.filter(
        (line) => old.includes(line) && !latest.includes(line) && text.includes(line),
      );
      expect(clashes.flatMap(({ mine }) => mine)).toEqual(expect.arrayContaining(left));
    }
  }
  expect(clashed).toBeGreaterThan(1_000);
  expect(unanswered).toBeGreaterThan(1_000);
});
