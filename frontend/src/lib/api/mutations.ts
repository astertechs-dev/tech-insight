import { callApi } from "./client";
import { ApiError, NO_ANSWER, type Reason } from "./error";
import type { ArticleInput, ArticleUpdate } from "./schema";

/** 返事がなくても、公開できていることがある。続けて試すと 2 件になるので、先に確かめてもらう */
const UNCONFIRMED: Reason = {
  ...NO_ANSWER,
  title: "公開できたか、分かりません",
  detail: "API から返事がありません。一覧に見当たらなければ、もう一度公開してください。",
};

/** 記事を公開し、番号の付いた記事を受け取る。 */
export async function postArticle(input: ArticleInput) {
  try {
    return await callApi((api) => api.POST("/api/v1/articles", { body: input }));
  } catch (error) {
    const unanswered = (error as ApiError).reason.type === NO_ANSWER.type;
    throw unanswered ? new ApiError(UNCONFIRMED) : error;
  }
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
