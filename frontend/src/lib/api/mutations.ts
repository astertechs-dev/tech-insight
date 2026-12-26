import { callApi } from "./client";
import { ApiError, isUnanswered } from "./error";
import type { ArticleInput, ArticleUpdate } from "./schema";

/**
 * 記事を公開し、公開した記事を受け取る。
 *
 * @param key 投稿の番号。返事が届かなくても、同じ番号と内容で送り直せば、記事は 1 件しかできない
 */
export function postArticle(input: ArticleInput, key: string) {
  return orUnsure(
    callApi((api) =>
      api.POST("/api/v1/articles", { params: { header: { "Idempotency-Key": key } }, body: input }),
    ),
    {
      title: "公開できたか、分かりません",
      next: "そのまま、もう一度公開してください。公開できていたときも、同じ記事が 2 つになることはありません。",
    },
  );
}

/** 記事を書き換え、保存された内容を受け取る。 */
export function putArticle(id: number, update: ArticleUpdate) {
  return callApi((api) =>
    api.PUT("/api/v1/articles/{article_id}", {
      params: { path: { article_id: id } },
      body: update,
    }),
  );
}

/** 記事を消す。`version` の後に、だれかが更新していたら、消さずに断られる。 */
export function deleteArticle(id: number, version: number) {
  // 続けて試しても、ほかの記事は消えない。もう消えていれば、記事が見つからないと答える
  return orUnsure(
    callApi((api) =>
      api.DELETE("/api/v1/articles/{article_id}", {
        params: { path: { article_id: id }, query: { version } },
      }),
    ),
    {
      title: "削除できたか、分かりません",
      next: "少し待ってから、もう一度試してください。",
    },
  );
}

/** 返事がなくても、API に届いていることがある。そのときは、うまくいかなかったとは言わずに、返事がない理由と、次にすることを伝える。 */
async function orUnsure<T>(answer: Promise<T>, { title, next }: { title: string; next: string }) {
  try {
    return await answer;
  } catch (error) {
    if (!isUnanswered(error as ApiError)) throw error;
    const { reason } = error as ApiError;
    throw new ApiError({ ...reason, title, detail: `${reason.title}。${next}` });
  }
}
