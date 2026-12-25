"use client";

import type { ReactNode } from "react";
import { relatedQuery } from "@/lib/api/queries";
import type { ArticleSummary } from "@/lib/api/schema";
import { dateOf, languageOf, topicOf } from "@/lib/article";
import { type Conditions, hrefWith } from "@/lib/conditions";
import { Answer } from "../answer";
import { ArticleFacts } from "../article-facts";
import { ROW_CLASSES, ROW_LINK_CLASSES } from "../article-link";
import { SwitchLink } from "../switch-link";
import { Cover } from "../thumbnail";

/** 横に並べる、内容の近い記事の件数 */
const SHOWN = 3;

type RelatedProps = {
  id: number;
  /** 横に並べた一覧の条件。選んだ記事を開いても、同じ一覧を横に残す */
  conditions: Conditions;
};

/** 読んでいる記事から、続けて読める記事。 */
export function Related({ id, conditions }: RelatedProps) {
  const linkTo = (article: ArticleSummary) => ({
    id: `related-${article.id}`,
    href: hrefWith(conditions, { article: article.id }),
    resume: true,
  });

  return (
    <aside aria-label="関連する記事" className="mt-7">
      <Answer query={relatedQuery(id)}>
        {(related) => (
          <div className="flex flex-col gap-7">
            <Group name="内容の近い記事">
              {related?.similar.length ? (
                <ol className="mt-3 grid grid-cols-1 gap-5 @lg:grid-cols-3">
                  {related.similar.slice(0, SHOWN).map(({ article }) => (
                    <li key={article.id} className="group relative min-w-0">
                      <SwitchLink
                        {...linkTo(article)}
                        lang={languageOf(article.title)}
                        className={ROW_LINK_CLASSES}
                      >
                        <Cover article={article} />
                        {topicOf(article.title) && (
                          <>
                            <span className="sr-only">: </span>
                            <span className="mt-2 block text-ui wrap-anywhere group-hover:underline">
                              {topicOf(article.title)}
                            </span>
                          </>
                        )}
                      </SwitchLink>
                      <ArticleFacts article={article} withoutCategory className="mt-0.5" />
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-ui text-ink-faint">
                  {!related || related.pending > 0
                    ? "近い記事を調べています…"
                    : "近い記事は見当たりません"}
                </p>
              )}
            </Group>
            {!!related?.same_content.length && (
              <Group name="同じ内容の記事">
                <ul className="-mx-2.5 mt-1">
                  {related.same_content.map((article) => (
                    <li
                      key={article.id}
                      className={`${ROW_CLASSES} px-2.5 py-1.75 text-ui pointer-coarse:py-3`}
                    >
                      <SwitchLink
                        {...linkTo(article)}
                        className={`${ROW_LINK_CLASSES} flex flex-wrap items-center justify-between gap-x-3`}
                      >
                        <span>{article.author}</span>
                        <time
                          dateTime={article.published_at}
                          className="text-data text-ink-faint tabular-nums"
                        >
                          {dateOf(article.published_at)}
                        </time>
                      </SwitchLink>
                    </li>
                  ))}
                </ul>
                {related.same_content_total > related.same_content.length && (
                  <p className="mt-1.5 text-data text-ink-faint">
                    このほかに{" "}
                    {(related.same_content_total - related.same_content.length).toLocaleString(
                      "ja-JP",
                    )}{" "}
                    件
                  </p>
                )}
              </Group>
            )}
          </div>
        )}
      </Answer>
    </aside>
  );
}

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-row">{name}</h2>
      {children}
    </section>
  );
}
