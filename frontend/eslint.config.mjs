import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import tailwind from "eslint-plugin-better-tailwindcss";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    // 色、書体、文字の大きさ、角の丸みは、globals.css で決めたものだけを使う
    plugins: { "better-tailwindcss": tailwind },
    settings: {
      "better-tailwindcss": {
        entryPoint: "src/app/globals.css",
        // クラスを定数にまとめるときは、名前を CLASSES で終える。ほかの名前では検査されない
        selectors: {
          extends: [
            {
              kind: "variable",
              name: "^[A-Z0-9_]*CLASSES$",
              match: [{ type: "strings" }, { type: "objectValues" }],
            },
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
