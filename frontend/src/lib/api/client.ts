import createClient from "openapi-fetch";
import { ApiError } from "./error";
import { apiOrigin } from "./origin";
import type { paths } from "./schema";

const onServer = typeof window === "undefined";

/** 画面のサーバーで API を待つ長さ。間に合わなければ、画面の枠だけを先に返す */
const SERVER_TIMEOUT_MS = 3_000;

/** サーバーからは直接、ブラウザーからは画面のサーバーを通して呼ぶ（`app/api/[...path]/route.ts`）。 */
function createApi() {
  return createClient<paths>({
    baseUrl: onServer ? apiOrigin() : window.location.origin,
    cache: "no-store",
    fetch: (request) =>
      onServer
        ? fetch(request, { signal: AbortSignal.timeout(SERVER_TIMEOUT_MS) })
        : fetch(request),
  });
}

type Answer<T> = { data?: T; error?: unknown; response: Response };

/**
 * API の定義から作った型のとおりに API を呼び、成功したときの中身だけを返す。
 *
 * 失敗したときは、必ず `ApiError` を投げる。
 */
export async function callApi<T>(
  call: (api: ReturnType<typeof createApi>) => Promise<Answer<T>>,
): Promise<T> {
  let answer: Answer<T>;
  try {
    answer = await call(createApi());
  } catch (cause) {
    throw new ApiError(cause);
  }
  if (!answer.response.ok) throw new ApiError(answer.error);
  return answer.data as T;
}
