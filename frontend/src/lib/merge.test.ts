import { describe, expect, it } from "vitest";
import type { Draft } from "./draft";
import { compare, contrast, merge, settle } from "./merge";

const BASE: Draft = {
  title: "止めずにリリースする",
  content: "はじめに\n\n準備をする。\n\n切り替える。\n\nおわりに",
  author: "Sato",
  category: "DevOps",
  published_at: "2026-01-31T09:00",
};

/** 本文の一部を書き換える */
const edited = (...changes: [from: string, to: string][]) =>
  changes.reduce((content, [from, to]) => content.replace(from, to), BASE.content);

const mergeFrom = (mine: Partial<Draft>, theirs: Partial<Draft>) =>
  merge({ ...BASE, ...mine }, BASE, { ...BASE, ...theirs });

/** 本文だけを直したときの、合わせた本文 */
const mergedContent = (mine: string, theirs: string) =>
  mergeFrom({ content: mine }, { content: theirs }).draft.content;

describe("merge", () => {
  it("違う項目や、違う行を直していたら、どちらの変更も残す", () => {
    const { draft, base, clashes } = mergeFrom(
      { title: "止めずに出す", content: edited(["準備をする", "支度をする"]) },
      { category: "Backend", content: edited(["おわりに", "まとめ"]) },
    );

    expect(draft).toEqual({
      ...BASE,
      title: "止めずに出す",
      content: edited(["準備をする", "支度をする"], ["おわりに", "まとめ"]),
      category: "Backend",
    });
    expect(base).toEqual({
      ...BASE,
      content: edited(["おわりに", "まとめ"]),
      category: "Backend",
    });
    expect(clashes).toEqual([]);
  });

  it("行の増減が違っても、それぞれの場所に合わせる", () => {
    const mine = edited(["はじめに\n\n", "# 流れ\n\nはじめに\n\n"]);
    const theirs = edited(["準備をする。\n\n", ""], ["おわりに", "おわりに\n\n## 参考"]);

    expect(mergedContent(mine, theirs)).toBe(
      "# 流れ\n\nはじめに\n\n切り替える。\n\nおわりに\n\n## 参考",
    );
  });

  it("同じところを、同じように直していたら、ぶつかったとはみなさない", () => {
    const { draft, clashes } = mergeFrom(
      {
        content: edited(["準備をする", "支度をする"], ["おわりに", "まとめ"]),
        category: "Backend",
      },
      { content: edited(["準備をする", "支度をする"]), category: "Backend" },
    );

    expect(draft.content).toBe(edited(["準備をする", "支度をする"], ["おわりに", "まとめ"]));
    expect(clashes).toEqual([]);
  });

  it("同じところを違うように直していたら、自分の変更を残し、両方の内容を答える", () => {
    const { draft, base, clashes } = mergeFrom(
      {
        content: edited(["準備をする。", "支度をする。\n急がない。"], ["切り替える", "入れ替える"]),
        category: "Backend",
      },
      {
        content: edited(
          ["はじめに", "# 流れ\nはじめに"],
          ["準備をする", "用意をする"],
          ["切り替える", "交代する"],
        ),
        category: "Frontend",
      },
    );

    expect(draft).toEqual({
      ...BASE,
      content: "# 流れ\nはじめに\n\n支度をする。\n急がない。\n\n入れ替える。\n\nおわりに",
      category: "Backend",
    });
    // ぶつかっていないところは、もう合わせてある
    expect(base).toEqual({ ...BASE, content: edited(["はじめに", "# 流れ\nはじめに"]) });
    expect(clashes).toMatchObject([
      {
        field: "content",
        line: 3,
        mine: ["支度をする。", "急がない。"],
        theirs: ["用意をする。"],
      },
      { field: "content", line: 6, mine: ["入れ替える。"], theirs: ["交代する。"] },
      { field: "category", line: 0, mine: ["Backend"], theirs: ["Frontend"] },
    ]);
  });

  it("直したところを消されていても、消したところを直されていても、ぶつかったとみなす", () => {
    const [fixed, removed] = [
      edited(["準備をする", "支度をする"]),
      edited(["準備をする。\n\n", ""]),
    ];

    const lines = ["支度をする。", ""];
    expect(mergeFrom({ content: fixed }, { content: removed })).toMatchObject({
      draft: { content: fixed },
      clashes: [{ line: 2, mine: lines, theirs: [] }],
    });
    expect(mergeFrom({ content: removed }, { content: fixed })).toMatchObject({
      draft: { content: removed },
      clashes: [{ line: 2, mine: [], theirs: lines }],
    });
  });

  /** 「準備をする。」を `text` に変え、後ろに空の行を足した本文 */
  const spaced = (text: string, blankLines: number) =>
    edited(["準備をする。\n", `${text}\n${"\n".repeat(blankLines)}`]);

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
      edited(["準備をする。\n\n切り替える。", "支度をして、切り替える。"]),
      spaced("準備をする。", 2),
      "支度をして、切り替える。",
    ],
    [
      "ほかの人だけが、文章も直した",
      spaced("準備をする。", 2),
      spaced("用意をする。", 0),
      "用意をする。 切り替える。",
    ],
  ])("空の行だけの違いは、ぶつかったとはみなさない: %s", (_, mine, theirs, kept) => {
    const { draft, clashes } = mergeFrom({ content: mine }, { content: theirs });

    expect(clashes).toEqual([]);
    expect(draft.content.replace(/\n+/g, " ")).toBe(`はじめに ${kept} おわりに`);
  });

  it("空の行だけの変更も、もう 1 人が直していないところなら残す", () => {
    const mine = spaced("準備をする。", 2);

    expect(mergedContent(mine, edited(["おわりに", "まとめ"]))).toBe(
      mine.replace("おわりに", "まとめ"),
    );
    expect(mergedContent(edited(["おわりに", "まとめ"]), mine)).toBe(
      mine.replace("おわりに", "まとめ"),
    );
  });

  it("本文の字下げは、変えると見え方も変わるので、比べる", () => {
    const { clashes } = mergeFrom(
      { content: edited(["準備をする。", "- 準備をする。"]) },
      { content: edited(["準備をする。", "  - 準備をする。"]) },
    );

    expect(clashes).toHaveLength(1);
  });

  it("隣り合う行を直していたら、1 か所でぶつかったとみなす", () => {
    const [mine, base, theirs] = ["朝食\n昼", "朝\n昼", "朝\n昼食"].map((content) => ({
      ...BASE,
      content,
    }));

    expect(merge(mine!, base!, theirs!).clashes).toMatchObject([
      { mine: ["朝食", "昼"], theirs: ["朝", "昼食"] },
    ]);
  });

  it("題名、著者、カテゴリの前後の空白は、比べない", () => {
    const { draft, clashes } = mergeFrom(
      { title: "新しい題名 ", author: "Sato ", category: " Backend" },
      { title: "新しい題名", author: "Mori", category: "Backend" },
    );

    expect(clashes).toEqual([]);
    expect(draft).toMatchObject({ title: "新しい題名 ", author: "Mori", category: " Backend" });
  });

  it("行がとても多くても、合わせられる", () => {
    const content = "\n".repeat(99_000);

    expect(
      merge(
        { ...BASE, content: `先頭\n${content}` },
        { ...BASE, content },
        { ...BASE, content: `${content}\n末尾` },
      ).draft.content,
    ).toBe(`先頭\n${content}\n末尾`);
  });
});

describe("compare", () => {
  const theirs = {
    ...BASE,
    title: "ほかの題名",
    content: edited(["準備をする", "用意をする"], ["おわりに", "まとめ"]),
  };
  const merged = merge(
    { ...BASE, title: "自分の題名", content: edited(["準備をする", "支度をする"]) },
    BASE,
    theirs,
  );
  /** 合わせた後に、書き足す */
  const write = (changes: Partial<Draft>, { draft, base } = merged) =>
    compare({ ...draft, ...changes }, base, theirs);
  const clashesOf = ({ clashes }: typeof merged) =>
    clashes.map(({ mine, theirs }) => [...mine, ...theirs]);

  it("書き足しても、ぶつかったところは変わらず、ほかのところが新しくぶつかることもない", () => {
    // ほかの人が書いた「まとめ」を、合わせた後で直す
    const content = merged.draft.content.replace("まとめ", "おわりのまとめ");

    const written = write({ content });
    expect(written.draft).toEqual({ ...merged.draft, content });
    expect(clashesOf(written)).toEqual(clashesOf(merged));
  });

  it("直す前の内容に書き戻しても、書いたものを変えず、ぶつかったままにする", () => {
    const changes = { title: BASE.title, content: edited(["おわりに", "まとめ"]) };

    const written = write(changes);
    expect(written.draft).toEqual({ ...merged.draft, ...changes });
    expect(clashesOf(written)).toEqual([
      [BASE.title, "ほかの題名"],
      ["準備をする。", "用意をする。"],
    ]);
  });

  it("今の記事と同じ内容にしたら、もうぶつからない。続きを書いても、ぶつかったことには戻らない", () => {
    const written = write({ title: "ほかの題名", content: theirs.content });
    expect(written).toEqual({ draft: theirs, base: theirs, clashes: [] });

    expect(clashesOf(write({ title: "ほかの題名の続き" }, written))).toEqual([]);
  });
});

describe("settle", () => {
  const theirs = {
    ...BASE,
    title: "ほかの題名",
    content: edited(["準備をする。", "用意をする。\n2 日かかる。"], ["切り替える", "交代する"]),
  };
  const mine = {
    ...BASE,
    title: "自分の題名",
    content: edited(["準備をする", "支度をする"], ["切り替える", "入れ替える"]),
  };
  const merged = merge(mine, BASE, theirs);
  /** 選んだ後に、もう一度合わせたもの */
  const again = ({ draft, base }: { draft: Draft; base: Draft }) => merge(draft, base, theirs);

  it("選んだところだけを置き換え、ほかはぶつかったままにする", () => {
    const [title, first, second] = merged.clashes;

    const { draft, clashes } = again(settle(merged, [first!], ({ theirs }) => theirs));
    expect(draft).toEqual({
      ...mine,
      content: edited(["準備をする。", "用意をする。\n2 日かかる。"], ["切り替える", "入れ替える"]),
    });
    expect(clashes).toMatchObject([
      { field: "title", mine: title!.mine },
      { field: "content", line: 5, mine: second!.mine, theirs: second!.theirs },
    ]);
  });

  it("前のところを残したまま、後ろのところだけを選んでもよい", () => {
    const { draft, base } = settle(merged, merged.clashes.slice(2), ({ theirs }) => theirs);

    expect(draft.content).toBe(edited(["準備をする", "支度をする"], ["切り替える", "交代する"]));
    expect(base.content).toBe(edited(["切り替える", "交代する"]));
  });

  it("すべてを置き換えると、今の記事と同じになる", () => {
    const { draft, clashes } = again(settle(merged, merged.clashes, ({ theirs }) => theirs));

    expect(draft).toEqual(theirs);
    expect(clashes).toEqual([]);
  });

  it("どちらとも違う内容にしても、選んだところは、もうぶつからない", () => {
    const { draft, base, clashes } = again(
      settle(merged, merged.clashes.slice(1, 2), ({ theirs, mine }) => [...theirs, ...mine]),
    );

    const both = "用意をする。\n2 日かかる。\n支度をする。";
    expect(draft.content).toBe(edited(["準備をする。", both], ["切り替える", "入れ替える"]));
    expect(base.content).toBe(edited(["準備をする。", "用意をする。\n2 日かかる。"]));
    expect(clashes.map(({ mine }) => mine)).toEqual([["自分の題名"], ["入れ替える。"]]);
  });
});

describe("contrast", () => {
  /** 違うところを、「」で囲んで見せる */
  const quoted = (one: string, other: string) =>
    contrast(one, other).map((parts) =>
      parts.map(({ text, matched }) => (matched ? `「${text}」` : text)).join(""),
    );

  it.each([
    [
      "Run distributed caching first.",
      "Run local caching at first.",
      "Run 「distributed」 caching first.",
      "Run 「local」 caching 「at 」first.",
    ],
    [
      "新しい版をAPIより先に起動する",
      "新しい版をDBより後で停止する",
      "新しい版を「API」より「先に起動」する",
      "新しい版を「DB」より「後で停止」する",
    ],
    ["同じ\n2 行目", "同じ", "同じ「\n2 行目」", "同じ"],
    ["", "足した", "", "「足した」"],
  ])("%j と %j の違うところが分かる", (one, other, first, second) => {
    expect(quoted(one, other)).toEqual([first, second]);
  });
});
