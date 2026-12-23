import { callApi } from "./client";
import type { ArticleInput } from "./schema";

/** 記事を公開し、番号の付いた記事を受け取る。 */
export const postArticle = (input: ArticleInput) =>
  callApi((api) => api.POST("/api/v1/articles", { body: input }));
