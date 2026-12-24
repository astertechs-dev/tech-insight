import { describe, expect, it } from "vitest";
import type { ArticleUpdate } from "./api/schema";
import { type Draft, draftOf } from "./draft";
import { clashesIn, type Edited, merge, rewrite, settle } from "./merge";

const ARTICLE: ArticleUpdate = {
  title: "止めずにリリースする",
  content: "はじめに\n\n準備をする。\n\n切り替える。\n\nおわりに",
  author: "Sato",
  category: "DevOps",
  published_at: "2026-01-31T00:00:00Z",
  version: 1,
};

/** 本文の一部を書き換える */
const replaced = (...changes: [from: string, to: string][]) =>
  changes.reduce((content, [from, to]) => content.replace(from, to), ARTICLE.content);

/** 記事を開いて、`changes` を書いたもの */
const write = (changes: Partial<Draft>, article = ARTICLE): Edited => ({
  draft: { ...draftOf(article), ...changes },
  base: { article, unsettled: [] },
});

/** ほかの人が、`changes` を保存した記事 */
const save = (changes: Partial<ArticleUpdate>, article = ARTICLE): ArticleUpdate => ({
  ...article,
  ...changes,
  version: article.version + 1,
});

const mergeFrom = (mine: Partial<Draft>, theirs: Partial<ArticleUpdate>) =>
  merge(write(mine), save(theirs));

/** ぶつかったところに 2 人が書いた行 */
const clashed = (edited: Edited) => clashesIn(edited).map(({ mine, theirs }) => [mine, theirs]);

describe("merge", () => {
  it("違う項目や、違う行を直していたら、どちらの変更も残す", () => {
    const theirs = save({ category: "Backend", content: replaced(["おわりに", "まとめ"]) });
    const mine = { title: "止めずに出す", content: replaced(["準備をする", "支度をする"]) };

    expect(merge(write(mine), theirs)).toEqual({
      draft: {
        ...draftOf(theirs),
        title: "止めずに出す",
        content: replaced(["準備をする", "支度をする"], ["おわりに", "まとめ"]),
      },
      base: { article: theirs, unsettled: [] },
    });
  });

  it("行の増減が違っても、それぞれの場所に合わせる", () => {
    const { draft } = mergeFrom(
      { content: replaced(["はじめに\n\n", "# 流れ\n\nはじめに\n\n"]) },
      { content: replaced(["準備をする。\n\n", ""], ["おわりに", "おわりに\n\n## 参考"]) },
    );

    expect(draft.content).toBe("# 流れ\n\nはじめに\n\n切り替える。\n\nおわりに\n\n## 参考");
  });

  it("同じところを、同じように直していたら、ぶつかったとはみなさない", () => {
    const merged = mergeFrom(
      {
        content: replaced(["準備をする", "支度をする"], ["おわりに", "まとめ"]),
        category: "Backend",
      },
      { content: replaced(["準備をする", "支度をする"]), category: "Backend" },
    );

    expect(merged.draft.content).toBe(
      replaced(["準備をする", "支度をする"], ["おわりに", "まとめ"]),
    );
    expect(clashed(merged)).toEqual([]);
  });

  it("同じところを違うように直していたら、自分の変更を残し、2 人の書いた行を答える", () => {
    const merged = mergeFrom(
      {
        content: replaced(
          ["準備をする。", "支度をする。\n急がない。"],
          ["切り替える", "入れ替える"],
        ),
        category: "Backend",
      },
      {
        content: replaced(
          ["はじめに", "# 流れ\nはじめに"],
          ["準備をする", "用意をする"],
          ["切り替える", "交代する"],
        ),
        category: "Frontend",
      },
    );

    expect(merged.draft).toMatchObject({
      content: "# 流れ\nはじめに\n\n支度をする。\n急がない。\n\n入れ替える。\n\nおわりに",
      category: "Backend",
    });
    expect(clashesIn(merged)).toEqual([
      {
        place: { field: "content", mine: { start: 3, end: 5 }, theirs: { start: 3, end: 4 } },
        mine: ["支度をする。", "急がない。"],
        theirs: ["用意をする。"],
      },
      {
        place: { field: "content", mine: { start: 6, end: 7 }, theirs: { start: 5, end: 6 } },
        mine: ["入れ替える。"],
        theirs: ["交代する。"],
      },
      {
        place: { field: "category", mine: { start: 0, end: 1 }, theirs: { start: 0, end: 1 } },
        mine: ["Backend"],
        theirs: ["Frontend"],
      },
    ]);
  });

  it("直したところを消されていても、消したところを直されていても、ぶつかったとみなす", () => {
    const fixed = replaced(["準備をする", "支度をする"]);
    const removed = replaced(["準備をする。\n\n", ""]);

    const [mine, theirs] = [
      mergeFrom({ content: fixed }, { content: removed }),
      mergeFrom({ content: removed }, { content: fixed }),
    ];
    expect(mine.draft.content).toBe(fixed);
    expect(clashed(mine)).toEqual([[["支度をする。", ""], []]]);
    expect(theirs.draft.content).toBe(removed);
    expect(clashed(theirs)).toEqual([[[], ["支度をする。", ""]]]);
  });

  /** 「準備をする。」を `text` に変え、後ろに空の行を足した本文 */
  const spaced = (text: string, blankLines: number) =>
    replaced(["準備をする。\n", `${text}\n${"\n".repeat(blankLines)}`]);

  it.each([
    [
      "2 人とも、空の行だけを変えた",
      spaced("準備をする。", 1),
      spaced("準備をする。", 2),
      "準備をする。 切り替える。",
    ],
    [
      "文章は同じように直した",
      spaced("支度をする。", 1),
      spaced("支度をする。", 2),
      "支度をする。 切り替える。",
    ],
    [
      "自分だけが、文章も直した",
      spaced("支度をする。", 0),
      spaced("準備をする。", 2),
      "支度をする。 切り替える。",
    ],
    [
      "自分だけが、空の行の前後を 1 つの文にまとめた",
      replaced(["準備をする。\n\n切り替える。", "支度をして、切り替える。"]),
      spaced("準備をする。", 2),
      "支度をして、切り替える。",
    ],
    [
      "ほかの人だけが、文章も直した",
      spaced("準備をする。", 2),
      spaced("用意をする。", 0),
      "用意をする。 切り替える。",
    ],
    [
      "自分は空の行の場所を変え、ほかの人は文章を消した",
      replaced(["\n準備をする。\n", "\n\n準備をする。"]),
      replaced(["準備をする。\n", ""]),
      "切り替える。",
    ],
  ])("空の行だけの違いは、ぶつかったとはみなさない: %s", (_, mine, theirs, kept) => {
    const merged = mergeFrom({ content: mine }, { content: theirs });

    expect(clashed(merged)).toEqual([]);
    expect(merged.draft.content.replace(/\n+/g, " ")).toBe(`はじめに ${kept} おわりに`);
  });

  it("空の行だけの変更も、もう 1 人が直していないところなら残す", () => {
    const [mine, theirs] = [spaced("準備をする。", 2), replaced(["おわりに", "まとめ"])];
    const both = mine.replace("おわりに", "まとめ");

    expect(mergeFrom({ content: mine }, { content: theirs }).draft.content).toBe(both);
    expect(mergeFrom({ content: theirs }, { content: mine }).draft.content).toBe(both);
  });

  it("本文の字下げは、変えると見え方も変わるので、比べる", () => {
    const merged = mergeFrom(
      { content: replaced(["準備をする。", "- 準備をする。"]) },
      { content: replaced(["準備をする。", "  - 準備をする。"]) },
    );

    expect(clashed(merged)).toEqual([[["- 準備をする。"], ["  - 準備をする。"]]]);
  });

  it("隣り合う行を直していたら、1 か所でぶつかったとみなす", () => {
    const article = { ...ARTICLE, content: "朝\n昼" };
    const merged = merge(write({ content: "朝食\n昼" }, article), save({ content: "朝\n昼食" }));

    expect(clashed(merged)).toEqual([
      [
        ["朝食", "昼"],
        ["朝", "昼食"],
      ],
    ]);
  });

  it("題名、著者、カテゴリの前後の空白は、比べない", () => {
    const merged = mergeFrom(
      { title: "新しい題名 ", author: "Sato ", category: " Backend" },
      { title: "新しい題名", author: "Mori", category: "Backend" },
    );

    expect(clashed(merged)).toEqual([]);
    expect(merged.draft).toMatchObject({
      title: "新しい題名 ",
      author: "Mori",
      category: " Backend",
    });
  });

  it("行がとても多くても、合わせられる", () => {
    const article = { ...ARTICLE, content: "\n".repeat(99_000) };
    const [mine, theirs] = [`先頭\n${article.content}`, `${article.content}\n末尾`];

    expect(merge(write({ content: mine }, article), save({ content: theirs })).draft.content).toBe(
      `先頭\n${article.content}\n末尾`,
    );
  });
});

describe("まだ選んでいないところがあるとき", () => {
  const merged = mergeFrom(
    { title: "自分の題名", content: replaced(["準備をする", "支度をする"]) },
    {
      title: "ほかの題名",
      content: replaced(["準備をする", "用意をする"], ["おわりに", "まとめ"]),
    },
  );
  const latest = merged.base.article;

  /** 合わせた後の本文の一部を書き換える */
  const writeOn = (from: string, to: string, edited = merged) =>
    rewrite(edited, { ...edited.draft, content: edited.draft.content.replace(from, to) });
  const inBody = (edited: Edited) =>
    clashesIn(edited)
      .filter(({ place }) => place.field === "content")
      .map(({ mine, theirs }) => [mine, theirs]);

  it("ほかのところに書いても、変わらない。ほかの人の変更を直しても、新しくぶつかったことにはならない", () => {
    const written = writeOn("まとめ", "おわりのまとめ", writeOn("はじめに", "# 流れ\nはじめに"));

    expect(written.draft.content).toBe(
      "# 流れ\nはじめに\n\n支度をする。\n\n切り替える。\n\nおわりのまとめ",
    );
    expect(clashed(written)).toEqual(clashed(merged));
    expect(written.base.unsettled[1]!.mine).toEqual({ start: 3, end: 4 });
  });

  it.each([
    ["中を直すと", "支度をする。", "先に支度をする。", ["先に支度をする。"], ["用意をする。"]],
    ["消しても", "支度をする。\n", "", [], ["用意をする。"]],
    [
      "すぐ上や下に書き足しても",
      "支度をする。",
      "上の行\n支度をする。\n下の行",
      ["支度をする。"],
      ["用意をする。"],
    ],
    [
      "続きと 1 つの行にまとめると",
      "支度をする。\n\n切り替える。",
      "支度をして、切り替える。",
      ["支度をして、切り替える。"],
      ["用意をする。", "", "切り替える。"],
    ],
    [
      "前の行と 1 つの行にまとめると",
      "はじめに\n\n支度をする。",
      "はじめに支度をする。",
      ["はじめに支度をする。"],
      ["はじめに", "", "用意をする。"],
    ],
  ])("%s、その分だけ、2 人の書いた行が変わる", (_, from, to, mine, theirs) => {
    expect(inBody(writeOn(from, to))).toEqual([[mine, theirs]]);
  });

  it("すぐ上の行を消してから、中を直しても、消した行は、ぶつかったところに入らない", () => {
    const written = writeOn("支度をする。", "先に支度をする。", writeOn("はじめに\n\n", ""));

    expect(inBody(written)).toEqual([[["先に支度をする。"], ["用意をする。"]]]);
  });

  it.each([
    ["新しい行", "はじめに\n\n", "はじめに\n\n下見をする。\n", ["下見をする。"], ["用意をする。"]],
    [
      "続きの行の頭",
      "\n切り替える。",
      "下見をする。\n切り替える。",
      ["下見をする。"],
      ["用意をする。", ""],
    ],
  ])("消したところの%sに書いたものは、消したものの代わりとみなす", (_, from, to, mine, theirs) => {
    const erased = writeOn("支度をする。\n", "");

    expect(inBody(writeOn(from, to, erased))).toEqual([[mine, theirs]]);
  });

  it("今の記事と同じ内容にしたら、もうぶつからない。続きを書いても、ぶつかったことには戻らない", () => {
    const same = rewrite(merged, draftOf(latest));
    expect(same).toEqual({ draft: draftOf(latest), base: { article: latest, unsettled: [] } });
    expect(clashed(rewrite(same, { ...same.draft, title: "ほかの題名の続き" }))).toEqual([]);

    const inContent = writeOn("支度をする。", "用意をする。", writeOn("はじめに", "# 流れ"));
    expect(clashed(inContent)).toEqual([[["自分の題名"], ["ほかの題名"]]]);
  });

  it.each([
    ["そのままでも", merged.draft],
    ["直す前の内容に書き戻してあっても", { ...draftOf(ARTICLE), author: "Sato" }],
  ])("ほかの人がまた保存したときは、%s、書いたものを変えず、ぶつかったままにする", (_, draft) => {
    const written = rewrite(merged, draft);
    const again = merge(written, save({ author: "Mori" }, latest));

    expect(again.draft).toEqual({ ...draft, author: "Mori" });
    expect(clashed(again)).toEqual([
      [[draft.title], ["ほかの題名"]],
      [[draft.content.split("\n")[2]], ["用意をする。"]],
    ]);
  });

  it("ほかの人が、同じところをまた直したら、新しい内容とぶつかる。自分と同じ内容なら、ぶつからない", () => {
    const saveOver = (to: string) =>
      merge(merged, save({ content: latest.content.replace("用意をする", to) }, latest));

    expect(inBody(saveOver("段取りをする"))).toEqual([[["支度をする。"], ["段取りをする。"]]]);
    expect(inBody(saveOver("支度をする"))).toEqual([]);
  });

  it("全体が同じ内容になったら、同じ行が何度も出てくる文章でも、もうぶつからない", () => {
    const open = (before: string, mine: string, theirs: string) => {
      const article = { ...ARTICLE, content: before };
      return merge(write({ content: mine }, article), save({ content: theirs }, article));
    };

    // ほかの人が、自分と同じ内容を保存した
    const one = open("準備をする。\n", "\n支度をする。\n", "");
    expect(clashed(one)).toHaveLength(1);
    const same = save({ content: one.draft.content }, one.base.article);
    expect(clashed(merge(one, same))).toEqual([]);

    // 自分が、今の記事と同じ内容に書き直した
    const other = open("朝\n昼\n夜\n\n夜\n\n朝\n朝", "朝\n\n\n\n朝\n朝", "朝\n\n\n夜\n\n朝\n朝");
    expect(clashed(other)).toHaveLength(1);
    expect(clashed(rewrite(other, draftOf(other.base.article)))).toEqual([]);
  });

  it("すぐ下の行を自分だけが直していても、その行は、ぶつかったところに入らない", () => {
    const article = { ...ARTICLE, content: "朝\n昼\n夜\n\nまた明日" };
    const mine = write({ content: article.content.replace("朝", "朝食") }, article);
    const theirs = save({ content: article.content.replace("朝", "早朝") }, article);
    const edited = merge(mine, theirs);
    const written = writeOn("昼", "昼食", edited);

    const saved = save({ content: theirs.content.replace("また明日", "また来週") }, theirs);
    expect(clashed(merge(written, saved))).toEqual([[["朝食"], ["早朝"]]]);
  });
});

describe("送ったものに返事がなかったとき", () => {
  const sent = {
    title: "自分の題名",
    content: replaced(["準備をする", "支度をする"], ["おわりに", "まとめ"]),
  };
  const saved = save(sent);

  /** 送った後に、`changes` を書いたもの */
  const writeOn = (changes: Partial<Draft>): Edited => {
    const { draft, base } = write(sent);
    return { draft: { ...draft, ...changes }, base: { ...base, sent: draft } };
  };
  /** 題名と 1 か所を直す前に書き戻し、もう 1 か所は続きを書いたもの */
  const written = writeOn({
    title: ARTICLE.title,
    content: replaced(["準備をする。", "支度をする。急がない。"]),
  });

  it("保存できていれば、送った後に書いたところだけを、自分の変更とみなす", () => {
    expect(merge(written, saved)).toEqual({
      draft: written.draft,
      base: { article: saved, unsettled: [] },
    });
  });

  it("保存できた後で、ほかの人が違うところを直していても、送った変更を、ほかの人のものとはみなさない", () => {
    const content = saved.content.replace("はじめに", "前置き").replace("切り替える", "入れ替える");
    const merged = merge(written, save({ content }, saved));

    expect(clashed(merged)).toEqual([]);
    expect(merged.draft).toEqual({
      ...written.draft,
      content: replaced(
        ["はじめに", "前置き"],
        ["準備をする。", "支度をする。急がない。"],
        ["切り替える", "入れ替える"],
      ),
    });
  });

  it("保存できた後で、ほかの人が同じところを直していたら、そこだけがぶつかる", () => {
    const content = saved.content.replace("支度をする", "支度を急ぐ");
    const merged = merge(written, save({ content }, saved));

    expect(merged.draft).toEqual(written.draft);
    expect(clashed(merged)).toEqual([[["支度をする。急がない。"], ["支度を急ぐ。"]]]);
  });

  it.each([
    ["書き換えた", "支度をする。", ["準備をする。"], ["支度をする。", "人を集める。"]],
    ["書き足した", "準備をする。\n道具を出す。", [], ["道具を出す。", "人を集める。"]],
  ])(
    "%sところを、送った後に書き戻していても、ほかの人も直していたら、どちらにするかを選んでもらう",
    (_, to, mine, theirs) => {
      const { draft, base } = write({ content: replaced(["準備をする。", to]) });
      const writtenBack = { draft: draftOf(ARTICLE), base: { ...base, sent: draft } };
      const latest = save({ content: replaced(["準備をする。", `${to}\n人を集める。`]) });
      const merged = merge(writtenBack, latest);

      expect(merged.draft).toEqual(draftOf(ARTICLE));
      expect(clashed(merged)).toEqual([[mine, theirs]]);
    },
  );

  describe.each([
    ["書き足した", ["準備をする。", "準備をする。\n\n道具を出す。"]],
    ["消した", ["準備をする。\n\n", ""]],
    ["書き換えた", ["準備をする。", "支度をする。"]],
  ] as [string, [string, string]][])("段落を%sとき", (_, change) => {
    const { draft, base } = write({ content: replaced(change) });
    const theirs: [string, string] = ["おわりに", "まとめ\n\n参考"];

    it("保存できていなければ、ほかの人が違うところを直していても、送った変更を残す", () => {
      const merged = merge(
        { draft, base: { ...base, sent: draft } },
        save({ content: replaced(theirs) }),
      );

      expect(merged.draft.content).toBe(replaced(change, theirs));
      expect(clashed(merged)).toEqual([]);
    });

    it("保存できていれば、その後でほかの人が違うところを直していても、書き戻したことを自分の変更とみなす", () => {
      const merged = merge(
        { draft: draftOf(ARTICLE), base: { ...base, sent: draft } },
        save({ content: replaced(change, theirs) }),
      );

      expect(merged.draft.content).toBe(replaced(theirs));
      expect(clashed(merged)).toEqual([]);
    });
  });

  it("保存できていなければ、段落が 1 つだけの記事に 2 人が段落を足しても、ぶつからない", () => {
    const article = { ...ARTICLE, content: "準備をする。" };
    const { draft, base } = write({ content: "準備をする。\n\n切り替える。" }, article);
    const merged = merge(
      { draft, base: { ...base, sent: draft } },
      save({ content: "はじめに\n\n準備をする。" }, article),
    );

    expect(merged.draft.content).toBe("はじめに\n\n準備をする。\n\n切り替える。");
    expect(clashed(merged)).toEqual([]);
  });

  it("保存できた変更の 1 つを、ほかの人が元に戻していたら、どちらにするかを選んでもらう", () => {
    const { draft, base } = writeOn({});
    const merged = merge(
      { draft, base },
      save({ ...sent, content: replaced(["おわりに", "まとめ"]) }),
    );

    expect(merged.draft).toEqual(draft);
    expect(clashed(merged)).toEqual([[["支度をする。"], ["準備をする。"]]]);
  });

  it("ほかの人が、送った変更の 1 つと同じように直していても、まだ保存していない変更は残る", () => {
    const { draft, base } = writeOn({});
    const merged = merge({ draft, base }, save({ title: "自分の題名", author: "Mori" }));

    expect(merged.draft).toEqual({ ...draft, author: "Mori" });
    expect(clashed(merged)).toEqual([]);
  });

  it("保存できていなければ、送った変更も、まだ保存していないものとして合わせる", () => {
    const theirs = { title: "ほかの題名", content: replaced(["切り替える", "入れ替える"]) };
    const merged = merge(writeOn({}), save(theirs));

    expect(merged.draft).toEqual({
      ...writeOn({}).draft,
      content: replaced(
        ["準備をする", "支度をする"],
        ["切り替える", "入れ替える"],
        ["おわりに", "まとめ"],
      ),
    });
    expect(clashed(merged)).toEqual([[["自分の題名"], ["ほかの題名"]]]);
  });

  it("空の行だけを直したところも、保存できていれば、書き戻したことを自分の変更とみなす", () => {
    const content = `\n${ARTICLE.content}`;
    const { draft, base } = write({ content });
    const cancelled = { draft: draftOf(ARTICLE), base: { ...base, sent: draft } };

    expect(merge(cancelled, save({ content })).draft).toEqual(draftOf(ARTICLE));
  });

  it("保存できた変更を、ほかの人が空の行で 2 つの段落に分けていたら、それに合わせる", () => {
    const { draft, base } = write({
      content: replaced(["準備をする。", "支度をする。\n道具を出す。"]),
    });
    const content = replaced(["準備をする。", "支度をする。\n\n道具を出す。"]);

    expect(merge({ draft, base: { ...base, sent: draft } }, save({ content })).draft.content).toBe(
      content,
    );
  });

  it("まだ選んでいないところがあっても、送ったのなら、上書きすると決めたものとみなす", () => {
    const { draft, base } = mergeFrom({ title: "自分の題名" }, { title: "ほかの題名" });
    expect(base.unsettled).toHaveLength(1);
    const again = merge(
      { draft, base: { ...base, sent: draft } },
      save({ author: "Mori" }, base.article),
    );

    expect(again.draft).toEqual({ ...draft, author: "Mori" });
    expect(clashed(again)).toEqual([]);
  });

  it("もとにした記事のままなら、何も変えない", () => {
    expect(merge(written, ARTICLE)).toEqual(written);
  });
});

describe("settle", () => {
  const mine = {
    title: "自分の題名",
    content: replaced(["準備をする", "支度をする"], ["切り替える", "入れ替える"]),
  };
  const merged = mergeFrom(mine, {
    title: "ほかの題名",
    content: replaced(["準備をする。", "用意をする。\n2 日かかる。"], ["切り替える", "交代する"]),
  });
  const latest = merged.base.article;
  const [title, first, second] = clashesIn(merged);

  it("選んだところだけを置き換え、ほかはぶつかったままにする", () => {
    const settled = settle(merged, [first!], ({ theirs }) => theirs);

    expect(settled.draft).toEqual({
      ...merged.draft,
      content: replaced(
        ["準備をする。", "用意をする。\n2 日かかる。"],
        ["切り替える", "入れ替える"],
      ),
    });
    expect(clashed(settled)).toEqual([
      [title!.mine, title!.theirs],
      [second!.mine, second!.theirs],
    ]);
  });

  it("すべてを置き換えると、今の記事と同じになる", () => {
    const settled = settle(merged, clashesIn(merged), ({ theirs }) => theirs);

    expect(settled).toEqual({ draft: draftOf(latest), base: { article: latest, unsettled: [] } });
  });

  it("選んだところは、どちらとも違う内容にしても、ほかの人がまた保存しても、もうぶつからない", () => {
    const settled = settle(merged, [first!], ({ theirs, mine }) => [...theirs, ...mine]);
    const again = merge(settled, save({ author: "Mori" }, latest));

    const both = "用意をする。\n2 日かかる。\n支度をする。";
    expect(again.draft.content).toBe(
      replaced(["準備をする。", both], ["切り替える", "入れ替える"]),
    );
    expect(clashesIn(again).map(({ mine }) => mine)).toEqual([["自分の題名"], ["入れ替える。"]]);
  });
});
