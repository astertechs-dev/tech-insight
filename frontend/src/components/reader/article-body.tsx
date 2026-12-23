"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useState } from "react";
import { languageOf } from "@/lib/article";

/** 一覧だけを見る人には要らないので、記事を開いたときに読み込む。 */
const Markdown = dynamic(
  () => import("../markdown/markdown").then(({ Markdown }) => Markdown).catch(() => PlainText),
  { loading: Loading },
);

/**
 * サーバーでは組み立てずに、読む人のブラウザーで組み立てる本文か。
 *
 * 組み立てにかかる時間は、書き方によっては、長さや、引用と箇条書きの深さの 2 乗に比例して延びる。
 * その間、サーバーはほかの人に答えられない。
 */
const isHeavy = (text: string) => text.length > 10_000 || DEEP_NEST.test(text);

/** 1 行の初めに、引用や箇条書きの印が 100 個より多く重なっているところ */
const DEEP_NEST = /^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])[ \t])){101}/m;

type ArticleBodyProps = {
  /** まだ届いていなければ `undefined` */
  text: string | undefined;
};

/** 記事の本文。Markdown として組み立てられなければ、書かれたままの文章を見せる。 */
export function ArticleBody({ text }: ArticleBodyProps) {
  // サーバーでは、いつまでも `false` のままになる
  const [loaded, setLoaded] = useState(false);
  // 本文が届くのを待たずに、表示する部品も読み込み始める
  useEffect(() => {
    const done = () => setLoaded(true);
    import("../markdown/markdown").then(done, done);
  }, []);

  if (text === undefined) return <Loading />;
  if (!loaded && isHeavy(text)) return <PlainText text={text} />;
  return (
    <Fallback key={text} instead={<PlainText text={text} />}>
      <Markdown text={text} />
    </Fallback>
  );
}

function Loading() {
  return <p className="text-ui text-ink-faint">本文を読み込んでいます…</p>;
}

function PlainText({ text }: { text: string }) {
  return (
    <div lang={languageOf(text)} className="prose whitespace-pre-wrap">
      {text}
    </div>
  );
}

type FallbackProps = {
  /** 失敗したときに、代わりに見せるもの */
  instead: ReactNode;
  children: ReactNode;
};

/** 中の部品が失敗しても、ほかの部分を巻き込まないようにする。 */
class Fallback extends Component<FallbackProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}
