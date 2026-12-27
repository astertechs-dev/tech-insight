/** 画面のサーバーが動いているかを答える。API の不調と取り違えないように、API には触れない。 */
export function GET() {
  return Response.json({ status: "ok" });
}
