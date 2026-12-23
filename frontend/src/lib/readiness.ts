import type { Problem } from "@/lib/api/schema";

export type Readiness = { ready: true } | { ready: false; title: string; detail: string };

/** API は、データベースを数秒待ってから理由を返す。その返事を受け取れる長さにする */
const TIMEOUT_MS = 10_000;

/** 画面のサーバーから、API とデータベースを使える状態かを確かめる。 */
export async function checkReadiness(): Promise<Readiness> {
  const url = new URL("/readyz", process.env.API_ORIGIN ?? "http://localhost:8000");
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { ready: true };

    const { title, detail }: Problem = await response.json();
    return { ready: false, title, detail };
  } catch (error) {
    console.error("API の状態を確かめられない", error);
    return {
      ready: false,
      title: "API から返事がありません",
      detail: "止まっているか、起動の途中です。少し待ってから、開き直してください。",
    };
  }
}
