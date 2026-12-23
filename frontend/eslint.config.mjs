import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import tailwind from "eslint-plugin-better-tailwindcss";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    // globals.css で決めていない色や大きさは、書いても効かない。気づかずに使うのを防ぐ
    plugins: { "better-tailwindcss": tailwind },
    settings: { "better-tailwindcss": { entryPoint: "src/app/globals.css" } },
    rules: { "better-tailwindcss/no-unknown-classes": "error" },
  },
  globalIgnores([".next/", "next-env.d.ts"]),
]);
