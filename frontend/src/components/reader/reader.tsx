"use client";

import { articleQuery } from "@/lib/api/queries";
import type { Conditions } from "@/lib/conditions";
import { Answer, useAnswer } from "../answer";
import { PageTitle } from "../page-title";
import { ArticleBody } from "./article-body";
import { ArticleHead } from "./article-head";
import { Band } from "./band";
import { useSpot } from "./spot";

/** 記事を開いたときに現在地を移す、記事の枠の id */
export const READER_ID = "reader";
const TITLE_ID = "article-title";

type ReaderProps = {
  id: number;
  conditions: Conditions;
};

/** 1 件の記事を読むところ。 */
export function Reader({ id, conditions }: ReaderProps) {
  const spot = useSpot(id, conditions);
  const { data } = useAnswer(articleQuery(id));
  // 本文が届くまでは、一覧で分かっていることを先に見せる
  const known = data ?? spot?.article;

  return (
    <article
      id={READER_ID}
      tabIndex={-1}
      aria-labelledby={TITLE_ID}
      // 短い記事に移っても、帯が画面の上に留まり、ボタンの場所が変わらない高さにする
      className="min-h-dvh border-line bg-ground outline-none sm:rounded-card sm:border beside:min-h-[calc(100dvh-1.75rem)]"
    >
      <PageTitle name={known?.title ?? "記事"} />
      <Band id={id} spot={spot} conditions={conditions} />
      <div className="@container px-gutter pt-6.5 pb-14">
        <Answer query={articleQuery(id)}>
          {(article) => (
            <>
              {known && <ArticleHead article={article ?? known} titleId={TITLE_ID} />}
              <div className="mt-6">
                <ArticleBody text={article?.content} />
              </div>
            </>
          )}
        </Answer>
      </div>
    </article>
  );
}
