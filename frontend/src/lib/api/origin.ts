/** API の場所。画面を組み立てるときではなく、動かすときの環境変数で決まる。 */
export function apiOrigin(): string {
  return process.env.API_ORIGIN ?? "http://localhost:8000";
}
