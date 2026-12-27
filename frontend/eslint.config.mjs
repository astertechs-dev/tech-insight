import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import tailwind from "eslint-plugin-better-tailwindcss";
import { defineConfig, globalIgnores } from "eslint/config";

/** 余白に使ってよい刻み。1 が 0.25rem */
const SPACES = "0|0\\.5|1|1\\.5|2|3|4|5|6|8|10|12|16|24|auto|gutter|control|notice|docked";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    // 色、書体、文字の大きさ、角の丸みは、globals.css で決めたものだけを使う。余白も、決めた刻みから選ぶ
    plugins: { "better-tailwindcss": tailwind },
    settings: {
      "better-tailwindcss": {
        entryPoint: "src/app/globals.css",
        // クラスを定数にまとめるときは、名前を CLASSES で終える。部品に渡すときは、ClassName で終える。
        // ほかの名前では検査されない
        selectors: {
          extends: [
            {
              kind: "variable",
              name: "^[A-Z0-9_]*CLASSES$",
              match: [{ type: "strings" }, { type: "objectValues" }],
            },
            { kind: "attribute", name: "^.+ClassName$", match: [{ type: "strings" }] },
          ],
        },
      },
    },
    rules: {
      "better-tailwindcss/no-unknown-classes": "error",
      "better-tailwindcss/no-restricted-classes": [
        "error",
        {
          restrict: [
            {
              pattern: `^(.*:)?!?(bg|text|font|leading|tracking|rounded|border|divide|ring|inset-ring|outline|shadow|fill|stroke|accent|caret|decoration|from|via|to)(-[a-z]+)*-\\[.*$`,
              message: "色や文字の大きさは、globals.css で決めてから名前で使う",
            },
            {
              pattern: `^(.*:)?!?-?((scroll-)?[mp](b[se]|[trblxyse])?|gap|space)-(?!([xy]-)?(${SPACES}|reverse)!?$).*$`,
              message: "余白は、決めた刻みから選ぶ",
            },
            {
              pattern: "^(.*:)?!?\\[[a-z-]+:.*$",
              message: "CSS を直接書く代わりに、globals.css で決めてから名前で使う",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([".next/", "next-env.d.ts"]),
]);
