import type { ArticleDetail } from "@/lib/api/schema";
import { dateOf } from "@/lib/article";
import { type Conditions, editHref, LIST_PATH } from "@/lib/conditions";
import { ArticleFacts, Dot } from "../article-facts";
import { CopyButton } from "../copy-button";
import { EditLink } from "../write-link";
import { DeleteArticle } from "./delete-article";

type ArticleFootProps = {
  article: ArticleDetail;
  conditions: Conditions;
};

/** 本文のあとに置く、だれがいつ公開したかと、記事に対してできること。編集してあれば、最後に更新した日も出す。 */
export function ArticleFoot({ article, conditions }: ArticleFootProps) {
  return (
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-x-5 border-t border-line pt-1.5">
      <ArticleFacts article={article}>
        {article.version > 1 && (
          <>
            <Dot />
            <span className="whitespace-nowrap">
              <time dateTime={article.updated_at} className="tabular-nums">
                {dateOf(article.updated_at)}
              </time>{" "}
              に更新
            </span>
          </>
        )}
      </ArticleFacts>
      <div className="flex flex-wrap items-center gap-x-5 text-ui">
        <CopyButton
          what="リンク"
          // 開いた人の一覧は、絞り込まれていないほうがよいので、記事だけの URL にする
          text={() => new URL(`${LIST_PATH}/${article.id}`, window.location.href).href}
          className="min-h-control underline-offset-3 hover:underline"
        >
          リンクをコピー
        </CopyButton>
        <EditLink
          article={article}
          href={editHref({ ...conditions, article: article.id })}
          className="inline-flex min-h-control items-center underline-offset-3 hover:underline"
        />
        <DeleteArticle article={article} conditions={conditions} />
      </div>
    </footer>
  );
}
