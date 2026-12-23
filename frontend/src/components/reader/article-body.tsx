"use client";

import dynamic from "next/dynamic";
import { Component, type ComponentType, type ReactNode, useEffect, useState } from "react";
import { languageOf } from "@/lib/article";
import { isHeavy } from "./heavy";

/** 一覧だけを見る人には要らないので、記事を開いたときに読み込む。 */
const loadMarkdown = () => import("../markdown/markdown");
const MarkdownOnDemand = dynamic(
  () =>
    loadMarkdown()
      .then(({ Markdown }) => Markdown)
      .catch(() => PlainText),
  { loading: Loading },
);

export type WithMarkdown = {
  /** 本文を表示する部品。渡さなければ、記事を開いたときに読み込む */
  Markdown?: ComponentType<{ text: string }>;
};

type ArticleBodyProps = WithMarkdown & {
  /** まだ届いていなければ `undefined` */
  text: string | undefined;
};

/** 記事の本文。Markdown として組み立てられなければ、書かれたままの文章を見せる。 */
export function ArticleBody({ text, Markdown = MarkdownOnDemand }: ArticleBodyProps) {
  // 本文が届くのを待たずに、表示する部品も読み込み始める
  useEffect(() => void loadMarkdown().catch(() => {}), []);

  if (text === undefined) return <Loading />;
  const asWritten = <PlainText text={text} />;
  return (
    <Fallback key={text} instead={asWritten}>
      {isHeavy(text) ? (
        <InBrowser before={asWritten}>
          <Markdown text={text} />
        </InBrowser>
      ) : (
        <Markdown text={text} />
      )}
    </Fallback>
  );
}

type InBrowserProps = {
  /** サーバーが見せるもの。ブラウザーでも、表示する部品を読み込むまでは、これを見せる */
  before: ReactNode;
  children: ReactNode;
};

function InBrowser({ before, children }: InBrowserProps) {
  const [loaded, setLoaded] = useState(false); // サーバーでは、いつまでも `false` のままになる
  useEffect(() => {
    const done = () => setLoaded(true);
    loadMarkdown().then(done, done);
  }, []);
  return loaded ? children : before;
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
