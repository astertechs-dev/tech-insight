import { type NextRequest, NextResponse } from "next/server";

/** `/articles/%ff` のように、文字に戻せない URL なら、ページがないと伝える。Next.js に任せると、500 を返す。 */
export function proxy({ nextUrl }: NextRequest) {
  try {
    decodeURIComponent(nextUrl.pathname);
  } catch {
    return NextResponse.rewrite(new URL("/not-found", nextUrl));
  }
}

export const config = { matcher: ["/articles/:path*", "/api/:path*"] };
