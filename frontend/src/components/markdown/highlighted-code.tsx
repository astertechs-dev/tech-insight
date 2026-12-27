import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import shell from "highlight.js/lib/languages/shell";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { createLowlight } from "lowlight";
import { useMemo } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";

/** 色分けする言語。増やすほど、コードのある記事を開くときに読み込む量も増える */
const highlighter = createLowlight({
  bash,
  css,
  diff,
  dockerfile,
  go,
  ini,
  java,
  javascript,
  json,
  python,
  rust,
  shell,
  sql,
  typescript,
  xml,
  yaml,
});

type HighlightedCodeProps = {
  code: string;
  /** `ts` や `toml` のような、別の呼び方でもよい。知らない言語なら、色を分けない */
  language: string;
};

/** 色分けしたコード。色は、付いたクラスに合わせて `app/prose.css` で決める。 */
export default function HighlightedCode({ code, language }: HighlightedCodeProps) {
  // 記事を書いている間は、文章が変わるたびに描き直す。変わっていないコードは、色分けし直さない
  return useMemo(() => {
    if (!highlighter.registered(language)) return code;
    return toJsxRuntime(highlighter.highlight(language, code), { Fragment, jsx, jsxs });
  }, [code, language]);
}
