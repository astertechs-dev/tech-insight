import createClient from "openapi-fetch";
import { ApiError } from "./error";
import { apiOrigin } from "./origin";
import type { paths } from "./schema";

const onServer = typeof window === "undefined";

/** 画面のサーバーで API を待つ長さ。間に合わなければ、画面の枠だけを先に返す */
const SERVER_TIMEOUT_MS = 3_000;

/**
 * API の定義から作った型のとおりに、API を呼ぶ。
 *
 * サーバーからは直接、ブラウザーからは画面のサーバーを通して呼ぶ（`app/api/[...path]/route.ts`）。
 */
export const api = createClient<paths>({
  baseUrl: onServer ? apiOrigin() : window.location.origin,
  cache: "no-store",
  fetch: (request) =>
    onServer ? fetch(request, { signal: AbortSignal.timeout(SERVER_TIMEOUT_MS) }) : fetch(request),
});

type Answer<T> = { data?: T; error?: unknown; response: Response };

/** 成功したときの中身だけを取り出す。失敗したときは、必ず `ApiError` を投げる。 */
export async function unwrap<T>(answer: Promise<Answer<T>>): Promise<T> {
  const { data, error, response } = await answer.catch((cause: unknown) => {
    throw new ApiError(cause);
  });
  if (!response.ok) throw new ApiError(error);
  return data as T;
}
