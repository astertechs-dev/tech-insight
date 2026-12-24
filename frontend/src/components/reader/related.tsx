"use client";

import type { ReactNode } from "react";
import { relatedQuery } from "@/lib/api/queries";
import type { ArticleSummary } from "@/lib/api/schema";
import { dateOf } from "@/lib/article";
import { type Conditions, hrefWith } from "@/lib/conditions";
import { Answer } from "../answer";
import { ROW_CLASSES, ROW_LINK_CLASSES } from "../article-link";
import { ArticleTitle } from "../article-title";
import { Author } from "../author";
import { Grain } from "../category";
import { SwitchLink } from "../switch-link";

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
    <aside aria-label="関連する記事">
      <Answer query={relatedQuery(id)}>
        {(related) => (
          <div className="grid grid-cols-1 gap-x-8 gap-y-7 @xl:grid-cols-2 @3xl:grid-cols-1">
            <Group name="内容の近い記事">
              {related?.similar.length ? (
                <ol className="-mx-2.5 mt-1">
                  {related.similar.map(({ article }) => (
                    <li key={article.id} className={`${ROW_CLASSES} py-2 pr-2.5 pl-7`}>
                      <Grain
                        category={article.category}
                        className="absolute top-3.5 left-2.5 size-2.25"
                      />
                      <ArticleTitle
                        as="p"
                        title={article.title}
                        look="related"
                        link={linkTo(article)}
                      />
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
                        <Author name={article.author} />
                        <time
                          dateTime={article.published_at}
                          className="text-data text-ink-faint tabular-nums"
                        >
                          {dateOf(article.published_at).date}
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
      <h2 className="text-ui font-bold text-ink-faint">{name}</h2>
      {children}
    </section>
  );
}
