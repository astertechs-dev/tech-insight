/** API の場所。画面を組み立てるときではなく、動かすときの環境変数で決まる。 */
export function apiOrigin(): string {
  const value = process.env.API_ORIGIN ?? "http://localhost:8000";
  const url = URL.parse(value);
  // 間違ったまま使うと、呼び出すたびに、検索した語を含む URL が失敗の記録に残る
  if (!url?.protocol.startsWith("http")) {
    throw new Error(`API_ORIGIN は http:// か https:// から始める（今の値: ${value}）`);
  }
  return url.origin;
}
