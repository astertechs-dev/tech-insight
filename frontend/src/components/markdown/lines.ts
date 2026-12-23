import type { Root } from "hast";
import { visit } from "unist-util-visit";

const BLOCKS = new Set(["h2", "h3", "h4", "h5", "h6", "p", "li", "blockquote", "pre", "tr", "hr"]);

/** 段落や箇条書きなどに、元の文章の何行目から何行目までかを付ける。書いているところを、仕上がりの中で見つけるのに使う。 */
export function markLines() {
  return (tree: Root) =>
    visit(tree, "element", ({ tagName, position, properties }) => {
      if (!position || !BLOCKS.has(tagName)) return;
      properties.dataFirstLine = position.start.line;
      properties.dataLastLine = position.end.line;
    });
}
