import { type NextRequest, NextResponse } from "next/server";

/** `/articles/%ff` のように、文字に戻せない URL なら、ページがないと伝える。Next.js に任せると、500 を返す。 */
export function proxy({ nextUrl }: NextRequest) {
  try {
    decodeURIComponent(nextUrl.pathname);
  } catch {
    return NextResponse.rewrite(new URL("/not-found", nextUrl));
  }
}

// API への呼び出しは通さない。10 MB を超える本文が途中で切れて、長すぎると伝えられなくなる
export const config = { matcher: "/articles/:path*" };
