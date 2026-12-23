import type { Heading, Root } from "mdast";
import { visit } from "unist-util-visit";

/** 本文の見出しを、いちばん大きいものが h2 になるようにずらす。h1 は、記事の題名に使っている。 */
export function startHeadingsFromH2() {
  return (tree: Root) => {
    const headings: Heading[] = [];
    visit(tree, "heading", (heading) => void headings.push(heading));

    const largest = Math.min(...headings.map(({ depth }) => depth));
    for (const heading of headings) {
      heading.depth = Math.min(heading.depth - largest + 2, 6) as Heading["depth"];
    }
  };
}
