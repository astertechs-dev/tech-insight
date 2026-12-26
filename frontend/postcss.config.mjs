/**
 * 同じ文字の範囲を受け持つ `@font-face` を、太さが違っても隣り合うように並べ直す。
 *
 * 書体の定義は、CSS の 9 割近くを占め、同じ範囲を太さごとに書いている。gzip は、32 KB より前に出てきた
 * 文字を使い回せないので、離れたままでは縮まない。同じ太さの中の順番は、変えない。
 */
const groupFontFaces = {
  postcssPlugin: "group-font-faces",
  OnceExit(root) {
    const groups = new Map();
    root.walkAtRules("font-face", (face) => {
      let range;
      face.walkDecls("unicode-range", ({ value }) => void (range = value));
      // 対応するブラウザーは、どれも woff2 を読める。使われない woff は配らない
      face.walkDecls("src", (src) => void (src.value = src.value.replace(/,[^,]*\.woff\).*$/, "")));
      groups.set(range, [...(groups.get(range) ?? []), face.remove()]);
    });
    root.prepend(...[...groups.values()].flat());
  },
};

const config = { plugins: ["@tailwindcss/postcss", groupFontFaces] };

export default config;
