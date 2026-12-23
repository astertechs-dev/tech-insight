import { describe, expect, it } from "vitest";
import { bold, code, heading, link, list, quote, type Tool } from "./edits";

/** 選んでいるところを | で挟んだ文章に、ボタンを `times` 回押したときの様子を、同じ形で答える */
function press(tool: Tool, marked: string, times = 1) {
  let selected = {
    text: marked.replaceAll("|", ""),
    start: marked.indexOf("|"),
    end: marked.lastIndexOf("|") - 1,
  };
  for (let i = 0; i < times; i++) {
    const { from, to, insert, start, end } = tool(selected);
    const text = selected.text.slice(0, from) + insert + selected.text.slice(to);
    selected = { text, start, end };
  }
  const { text, start, end } = selected;
  return `${text.slice(0, start)}|${text.slice(start, end)}|${text.slice(end)}`;
}

describe("押すと印が付き、選んでいた文字は、選んだままになる", () => {
  it.each([
    ["太字", bold, "新しい版を|先に|起動", "新しい版を**|先に|**起動"],
    ["太字（何も選んでいない）", bold, "先に||起動", "先に**||**起動"],
    ["太字（端の空白は、挟むと印にならないので、外に残す）", bold, "a| b |c", "a **|b|** c"],
    ["見出し", heading, "前\n手|順|\n後", "前\n## 手|順|\n後"],
    ["箇条書き（何行でも）", list, "前\n1 |行目\n2 行|目", "前\n- 1 |行目\n- 2 行|目"],
    ["引用（空の行も、つなげる）", quote, "|a\n\nb|", "> |a\n> \n> b|"],
    ["コード（1 行の中）", code, "|npm ci| を使う", "`|npm ci|` を使う"],
    ["コード（何行か）", code, "前\na|b\nc|d\n後", "前\n```\n|ab\ncd|\n```\n後"],
    ["コード（何もない行）", code, "前\n||\n後", "前\n```\n||\n```\n後"],
    // 行をまるごと選ぶと、次の行の先頭までが選ばれる。次の行には付けない
    ["見出し（まるごと 1 行）", heading, "|手順\n|次の行", "## |手順\n|次の行"],
    ["箇条書き（まるごと 2 行）", list, "|a\nb\n|c", "- |a\n- b\n|c"],
    ["コード（まるごと 1 行）", code, "|npm ci\n|次の行", "```\n|npm ci|\n```\n次の行"],
  ] satisfies [string, Tool, string, string][])("%s", (_, tool, before, after) => {
    expect(press(tool, before)).toBe(after);
  });
});

it.each([
  ["太字", bold, "新しい版を|先に|起動"],
  ["太字（何も選んでいない）", bold, "先に||起動"],
  ["太字（文章の始めから終わりまで）", bold, "|先に|"],
  ["見出し", heading, "前\n手|順|\n後"],
  ["箇条書き", list, "1 |行目\n2 行|目"],
  ["引用", quote, "|a\n\nb|"],
  ["コード（1 行の中）", code, "|npm ci| を使う"],
  ["コード（何行か）", code, "前\n|a\nb|\n後"],
  ["リンク", link, "この|手順|を見る"],
  ["リンク（何も選んでいない）", link, "この||を見る"],
] satisfies [string, Tool, string][])("%sは、2 回押すと元に戻る", (_, tool, before) => {
  expect(press(tool, before, 2)).toBe(before);
});

it("まるごと 1 行をコードにしたあと、もう一度押すと、行はそのままで、印だけが外れる", () => {
  expect(press(code, "前\n|npm ci\n|後", 2)).toBe("前\n|npm ci|\n後");
});

describe("もう付いている印は、重ねない", () => {
  it.each([
    ["ほかの深さの見出しは、外す", heading, "### 手|順|", "手|順|"],
    ["別の印の箇条書きも、外す", list, "* a||\n1", "a||\n1"],
    ["付いていない行があれば、どの行にも 1 つずつ付ける", list, "|- a\nb|", "|- a\n- b|"],
    ["行の始めにいても、前の行へは動かない", heading, "前\n||## 手順", "前\n||手順"],
    ["行き先にかっこがあるリンクも、外す", link, "[|Go|](/wiki/Go_(言語))を見る", "|Go|を見る"],
  ] satisfies [string, Tool, string, string][])("%s", (_, tool, before, after) => {
    expect(press(tool, before)).toBe(after);
  });
});

describe("ほかのものの印は、外さない", () => {
  it.each([
    [
      "コードとコードの間の行",
      code,
      "```sh\na\n```\n次に |b| を使う\n```sh\nb\n```",
      "```sh\na\n```\n次に `|b|` を使う\n```sh\nb\n```",
    ],
    [
      "コードとコードの間の行（前に、1 行で書いた「```」がある）",
      code,
      "```a``` を使う\n```\na\n```\n|b| を使う\n```\nb\n```",
      "```a``` を使う\n```\na\n```\n`|b|` を使う\n```\nb\n```",
    ],
    ["画像の説明", link, "![|図|](a.png)", "![[図](|url|)](a.png)"],
  ] satisfies [string, Tool, string, string][])("%s", (_, tool, before, after) => {
    expect(press(tool, before)).toBe(after);
  });
});

it("リンクは、続けて行き先を貼り付けられるように、行き先を選ぶ。文字がなければ、先に文字を書く", () => {
  expect(press(link, "この|手順|を見る")).toBe("この[手順](|url|)を見る");
  expect(press(link, "この||を見る")).toBe("この[||](url)を見る");
  expect(press(link, "| 手順\n|次の行")).toBe(" [手順](|url|)\n次の行"); // 端の空白や改行は含めない
});
