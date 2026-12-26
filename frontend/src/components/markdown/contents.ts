import type { Element, Root } from "hast";
import { SKIP, visit } from "unist-util-visit";

/** 1 つの画面にほぼ収まるので、見出しを並べなくても見渡せる長さ */
const SHORT = 1_500;
/** 並べる見出し。`startHeadingsFromH2` で、いちばん大きいものが h2 になっている */
const LEVELS = ["h2", "h3"];

/** 長い本文の始めに、見出しへ移るリンクを並べる。押したときの動きは、本文の中のほかのリンクと同じになる。 */
export function addContents() {
  return (tree: Root) => {
    // 引用や脚注の中の見出しは、記事の区切りではないので、並べない
    const headings = tree.children.filter(
      (node): node is Element => node.type === "element" && LEVELS.includes(node.tagName),
    );
    if (headings.length < 3 || (tree.position?.end.offset ?? 0) <= SHORT) return;

    const items = headings.map((heading) =>
      element("li", { dataLevel: LEVELS.indexOf(heading.tagName) }, [
        element("a", { href: `#${String(heading.properties.id)}` }, [
          { type: "text", value: textOf(heading) },
        ]),
      ]),
    );
    tree.children.unshift(element("nav", {}, items));
  };
}

function element(
  tagName: string,
  properties: Element["properties"],
  children: Element["children"],
): Element {
  return { type: "element", tagName, properties, children };
}

/** 見出しの文字だけを取り出す。脚注の番号は除く。 */
function textOf(heading: Element): string {
  const texts: string[] = [];
  visit(heading, (node) => {
    if (node.type === "element" && node.tagName === "sup") return SKIP;
    if (node.type === "text") texts.push(node.value);
  });
  return texts.join("");
}
