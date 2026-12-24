import { callApi } from "./client";
import { ApiError, isUnanswered, NO_ANSWER, type Reason } from "./error";
import type { ArticleInput, ArticleUpdate } from "./schema";

/** 記事を公開し、番号の付いた記事を受け取る。 */
export function postArticle(input: ArticleInput) {
  // 続けて試すと 2 件になるので、公開できていないかを、先に確かめてもらう
  return orUnsure(
    callApi((api) => api.POST("/api/v1/articles", { body: input })),
    {
      title: "公開できたか、分かりません",
      detail: "API から返事がありません。一覧に見当たらなければ、もう一度公開してください。",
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
      detail: "API から返事がありません。少し待ってから、もう一度試してください。",
    },
  );
}

/** 返事がなくても、API に届いていることがある。そのときは、うまくいかなかったとは言わずに、`unsure` を伝える。 */
async function orUnsure<T>(answer: Promise<T>, unsure: Pick<Reason, "title" | "detail">) {
  try {
    return await answer;
  } catch (error) {
    throw isUnanswered(error as ApiError) ? new ApiError({ ...NO_ANSWER, ...unsure }) : error;
  }
}
