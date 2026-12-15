import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Pemeriksaan ringan (hanya keberadaan cookie). Validasi sesi sebenarnya ada di halaman.
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("session");
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/beranda") && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if ((pathname === "/login" || pathname === "/register") && hasSession) {
    return NextResponse.redirect(new URL("/beranda", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/beranda/:path*", "/login", "/register"] };
