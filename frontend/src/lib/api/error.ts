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

/** 返事がないのは、使う人の端末が、ネットワークにつながっていないためである。 */
const OFFLINE: Reason = {
  ...NO_ANSWER,
  title: "ネットワークにつながっていません",
  detail: "つながりを確かめてから、もう一度試してください。",
};

/** API を呼んだ結果が、成功ではなかった。 */
export class ApiError extends Error {
  readonly reason: Reason;

  /** @param cause API が返した理由か、通信に失敗した原因 */
  constructor(cause: unknown) {
    const reason = isReason(cause) ? cause : isOffline() ? OFFLINE : NO_ANSWER;
    super(reason.title, { cause });
    this.name = "ApiError";
    this.reason = reason;
  }
}

/** 入力の間違いで断られた。ほかの失敗と違って、何も保存されていないことが分かる。 */
export function isInvalid(error: Pick<ApiError, "reason">): boolean {
  return error.reason.type === "/problems/invalid-input";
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
export function isUnanswered(error: Pick<ApiError, "reason">): boolean {
  return error.reason.type === NO_ANSWER.type;
}

/** 画面のサーバーには `onLine` がないので、いつも `false` になる。 */
function isOffline() {
  return globalThis.navigator?.onLine === false;
}

function isReason(value: unknown): value is Reason {
  return typeof value === "object" && value !== null && "title" in value && "detail" in value;
}
