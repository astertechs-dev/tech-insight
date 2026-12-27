"use client";

import { useRef, useState } from "react";
import { articleQuery, relatedQuery, relatedTo } from "@/lib/api/queries";
import type { Conditions } from "@/lib/conditions";
import { Answer, useAnswer } from "../answer";
import { ArticleTitle } from "../article-title";
import { KeepPlace } from "../keep-place";
import { PageTitle } from "../page-title";
import { Banner } from "../thumbnail";
import { ArticleBody, type WithMarkdown } from "./article-body";
import { ArticleFoot } from "./article-foot";
import { BackLink } from "./back-link";
import { Related } from "./related";
import { SpotLabel } from "./spot-label";
import { useSpot } from "./spot";
import { Steps } from "./steps";

/** 記事を開いたときに現在地を移す、記事の枠の id */
export const READER_ID = "reader";

type ReaderProps = WithMarkdown & {
  id: number;
  /** 記事を選ぶまで、一覧の始めの記事を見せているか */
  preview: boolean;
  /** 狭い画面でも、選ぶ前から見せるか */
  leading: boolean;
  conditions: Conditions;
  /** 一覧へ現在地を移す。一覧と並んでいなければ、`false` を返す */
  onReturn: () => boolean;
};

/** 1 件の記事を読むところ。 */
export function Reader({ id, preview, leading, conditions, Markdown, onReturn }: ReaderProps) {
  const frame = useRef<HTMLElement>(null);
  const spot = useSpot(id, conditions);
  const { data: article, outdated } = useAnswer(articleQuery(id));
  const { data: related } = useAnswer(relatedQuery(id));

  // 本文が届くまでは、選ぶ前に見えていた一覧や、関連する記事で分かっていることを使う
  const found =
    (!outdated && article) ||
    spot?.article ||
    (related && relatedTo(related).find((article) => article.id === id));
  // 関連する記事は、本文より先に、選んだ記事のものに入れ替わることがある。見つけたものを取っておく
  const [kept, keep] = useState(found);
  if (found && found !== kept) keep(found);
  const opened = found ?? (kept?.id === id ? kept : undefined);
  const title = opened?.title ?? "記事";
  // 選ぶまでは、狭い画面ではすぐ下に一覧がある。前後や、ほかの記事への案内は要らない
  const besideOnly = preview ? "max-beside:hidden" : "";
  // 確かめる枠を開いたまま画面が狭くなったら、閉じるまで隠さない。隠すと、枠が見えないまま、ほかのものを押せなくなる
  const hidden = preview && !leading ? "max-beside:not-has-[dialog[open]]:hidden" : "";

  return (
    <article
      ref={frame}
      id={READER_ID}
      tabIndex={-1}
      aria-label={title}
      className={`@container max-w-240 px-gutter pt-5 pb-8 outline-none beside:px-8 beside:pt-8 beside:pb-12 wide:px-12 ${hidden}`}
    >
      {!preview && <PageTitle name={title} />}
      <BackLink preview={preview} conditions={conditions} onReturn={onReturn} />
      {opened && <Banner article={opened} />}
      <SpotLabel spot={spot} />
      <Answer query={articleQuery(id)} waiting="記事を読み込んでいます…">
        {(article) => {
          const known = article ?? opened;
          return (
            <>
              {known && (
                <header>
                  <ArticleTitle as={preview ? "h2" : "h1"} title={known.title} look="page" />
                </header>
              )}
              <div className="mt-5">
                {/* ほかの記事に移ったら、横に送った表やコードを、はじめの位置に戻す */}
                <ArticleBody key={article?.id} text={article?.content} Markdown={Markdown} />
              </div>
            </>
          );
        }}
      </Answer>
      {/* 記事を受け取れなければ、理由だけを伝える */}
      <KeepPlace to={frame}>
        {article && (
          <>
            {/* 次の記事が届くまでは、見えている前の記事のものを残す */}
            <ArticleFoot key={article.id} article={article} conditions={conditions} />
            <div className={besideOnly}>
              <Steps spot={spot} />
              <Related id={id} conditions={conditions} />
            </div>
          </>
        )}
      </KeepPlace>
    </article>
  );
}
