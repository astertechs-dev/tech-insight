import type { Problem } from "./schema";

/** 画面にそのまま出せる、失敗の理由。 */
export type Reason = Pick<Problem, "type" | "title" | "detail" | "errors">;

/** API から理由が届かなかったときに、代わりに伝える。 */
export const NO_ANSWER: Reason = {
  type: "/problems/no-answer",
  title: "API から返事がありません",
  detail: "止まっているか、起動の途中です。少し待ってから、もう一度試してください。",
  errors: [],
};

/** API を呼んだ結果が、成功ではなかった。 */
export class ApiError extends Error {
  readonly reason: Reason;

  /** @param cause API が返した理由か、通信に失敗した原因 */
  constructor(cause: unknown) {
    const reason = isReason(cause) ? cause : NO_ANSWER;
    super(reason.title, { cause });
    this.name = "ApiError";
    this.reason = reason;
  }
}

/** 記事が消されたか、はじめからなかった。 */
export function isNotFound(error: Pick<ApiError, "reason"> | null | undefined): boolean {
  return error?.reason.type === "/problems/article-not-found";
}

/** 読み込んだ後に、ほかの人が記事を更新していた。 */
export function isConflict(error: ApiError): boolean {
  return error.reason.type === "/problems/article-conflict";
}

/** 返事がなかった。断られたとは限らず、API に届いていることもある。 */
export function isUnanswered(error: ApiError): boolean {
  return error.reason.type === NO_ANSWER.type;
}

function isReason(value: unknown): value is Reason {
  return typeof value === "object" && value !== null && "title" in value && "detail" in value;
}
