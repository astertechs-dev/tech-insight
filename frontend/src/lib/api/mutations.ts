import { callApi } from "./client";
import { ApiError, isUnanswered } from "./error";
import type { ArticleInput, ArticleUpdate } from "./schema";

/**
 * 記事を公開し、公開した記事を受け取る。
 *
 * @param key 投稿の番号。返事が届かなくても、同じ番号と内容で送り直せば、記事は 1 件しかできない
 */
export function postArticle(input: ArticleInput, key: string) {
  return callApi((api) =>
    api.POST("/api/v1/articles", { params: { header: { "Idempotency-Key": key } }, body: input }),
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
export async function deleteArticle(id: number, version: number) {
  try {
    await callApi((api) =>
      api.DELETE("/api/v1/articles/{article_id}", {
        params: { path: { article_id: id }, query: { version } },
      }),
    );
  } catch (error) {
    if (!isUnanswered(error as ApiError)) throw error;
    // API に届いて、消えていることがある。続けて試しても、ほかの記事は消えない。もう消えていれば、
    // 記事が見つからないと答える
    const { reason } = error as ApiError;
    throw new ApiError({
      ...reason,
      title: "削除できたか、分かりません",
      detail: `${reason.title}。少し待ってから、もう一度試してください。`,
    });
  }
}

/** 消した記事を元に戻し、戻した記事を受け取る。返事が届かなくても、続けて試せる。 */
export function restoreArticle(id: number) {
  return callApi((api) =>
    api.PUT("/api/v1/articles/{article_id}/restore", { params: { path: { article_id: id } } }),
  );
}
