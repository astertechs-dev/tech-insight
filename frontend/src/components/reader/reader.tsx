"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { articleQuery, relatedQuery, relatedTo } from "@/lib/api/queries";
import type { Conditions } from "@/lib/conditions";
import { Answer, useAnswer } from "../answer";
import { PageTitle } from "../page-title";
import { ArticleBody, type WithMarkdown } from "./article-body";
import { ArticleHead } from "./article-head";
import { Band } from "./band";
import { DeleteArticle } from "./delete-article";
import { Related } from "./related";
import { useSpot } from "./spot";

/** 記事を開いたときに現在地を移す、記事の枠の id */
export const READER_ID = "reader";

type ReaderProps = WithMarkdown & {
  id: number;
  conditions: Conditions;
};

/** 1 件の記事を読むところ。 */
export function Reader({ id, conditions, Markdown }: ReaderProps) {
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

  return (
    <article
      id={READER_ID}
      tabIndex={-1}
      aria-label={title}
      // 短い記事に移っても、帯が画面の上に留まり、ボタンの場所が変わらない高さにする
      className="min-h-dvh border-line bg-ground outline-none sm:rounded-card sm:border beside:min-h-[calc(100dvh-1.75rem)]"
    >
      <PageTitle name={title} />
      <Band id={id} spot={spot} conditions={conditions} />
      {/* 上に留まる帯に、移った先が隠れないようにする */}
      <div className="@container px-gutter pt-6.5 pb-14 **:scroll-mt-18">
        <div className="@3xl:grid @3xl:grid-cols-[minmax(0,1fr)_14.5rem] @3xl:items-start @3xl:gap-x-8">
          <div>
            <Answer query={articleQuery(id)} waiting="記事を読み込んでいます…">
              {(article) => {
                const known = article ?? opened;
                return (
                  <>
                    {known && <ArticleHead article={known} />}
                    <div className="mt-6">
                      {/* ほかの記事に移ったら、横に送った表やコードを、はじめの位置に戻す */}
                      <ArticleBody key={article?.id} text={article?.content} Markdown={Markdown} />
                    </div>
                  </>
                );
              }}
            </Answer>
          </div>
          {/* 記事を受け取れなければ、理由だけを伝える */}
          {article && (
            <Column id={id}>
              <Related id={id} conditions={conditions} />
              {/* 次の記事が届くまでは、見えている前の記事のものを残す */}
              <DeleteArticle key={article.id} article={article} conditions={conditions} />
            </Column>
          )}
        </div>
      </div>
    </article>
  );
}

type ColumnProps = {
  /** 開いている記事の番号 */
  id: number;
  children: ReactNode;
};

/** 本文に添えるもの。広ければ本文の横に留まり、狭ければ本文の下に並ぶ。 */
function Column({ id, children }: ColumnProps) {
  const column = useRef<HTMLDivElement>(null);
  // 横に留まる間は中だけを送れる。別の記事に移ったら、前の記事で送ったところではなく、上から見せる
  useLayoutEffect(() => {
    if (column.current) column.current.scrollTop = 0;
  }, [id]);

  return (
    <div
      ref={column}
      className="mt-12 border-t border-line pt-7 @3xl:sticky @3xl:top-19.5 @3xl:-mx-2.5 @3xl:mt-0 @3xl:max-h-[calc(100dvh-6rem)] @3xl:scrollbar-thin @3xl:overflow-y-auto @3xl:border-0 @3xl:px-2.5 @3xl:pt-0"
    >
      {children}
    </div>
  );
}
