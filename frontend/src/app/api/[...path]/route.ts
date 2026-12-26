import { NO_ANSWER } from "@/lib/api/error";
import { apiOrigin } from "@/lib/api/origin";

const TIMEOUT_MS = 30_000;

/** 渡す見出し。ほかは 2 つのサーバーの間の都合なので、そのまま渡すと食い違う */
const REQUEST_HEADERS = ["accept", "content-type", "idempotency-key"];
const RESPONSE_HEADERS = ["content-type", "location", "x-request-id"];

/**
 * ブラウザーからの呼び出しを画面と同じ場所で受けて、API に渡す。
 *
 * ブラウザーに API の場所を教えずに済み、別の場所からの呼び出しを許す設定（CORS）も要らない。
 * Next.js の rewrite を使わないのは、API につながらないときに、検索した語を含む URL をログに残すためである。
 */
async function forward(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const body = await request.text();
  try {
    const response = await fetch(new URL(pathname + search, apiOrigin()), {
      method: request.method,
      headers: pick(request.headers, REQUEST_HEADERS),
      body: body || undefined,
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    return new Response(response.body, {
      status: response.status,
      headers: pick(response.headers, RESPONSE_HEADERS),
    });
  } catch (error) {
    // 使う人が待たずにやめたときは、API の失敗ではない
    if (!request.signal.aborted) console.error("API につながらない", error);
    return Response.json(
      { ...NO_ANSWER, status: 502 },
      { status: 502, headers: { "content-type": "application/problem+json" } },
    );
  }
}

function pick(headers: Headers, names: string[]): Headers {
  return new Headers([...headers].filter(([name]) => names.includes(name)));
}

export { forward as DELETE, forward as GET, forward as POST, forward as PUT };
