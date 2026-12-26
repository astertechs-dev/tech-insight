import type { Element, Root } from "hast";
import { SKIP, visit } from "unist-util-visit";

/** 1 つの画面にほぼ収まるので、見出しを並べなくても見渡せる長さ */
const SHORT = 1_500;

/** 長い本文の始めに、見出しへ移るリンクを並べる。押したときの動きは、本文の中のほかのリンクと同じになる。 */
export function addContents() {
  return (tree: Root) => {
    // 引用や脚注の中の見出しは、記事の区切りではないので、並べない
    const all = tree.children.filter(
      (node): node is Element =>
        node.type === "element" && /^h[2-6]$/.test(node.tagName) && textOf(node) !== "",
    );
    const levels = [...new Set(all.map(({ tagName }) => tagName))].sort().slice(0, 2);
    const headings = all.filter(({ tagName }) => levels.includes(tagName));
    if (headings.length < 3 || (tree.position?.end.offset ?? 0) <= SHORT) return;

    const items = headings.map((heading) =>
      element("li", { dataLevel: levels.indexOf(heading.tagName) }, [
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

/** 見出しの文字だけを取り出す。脚注の番号は除く。`<Suspense>` のような文字は、この段階では `raw` に入っている。 */
function textOf(heading: Element): string {
  const texts: string[] = [];
  visit(heading, (node) => {
    if (node.type === "element" && node.tagName === "sup") return SKIP;
    if (node.type === "text" || node.type === "raw") texts.push(node.value);
  });
  return texts.join("").trim();
}
