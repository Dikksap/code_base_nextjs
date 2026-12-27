import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Pemeriksaan ringan (hanya keberadaan cookie). Validasi sesi sebenarnya ada di halaman.
// Redirect dari /login & /register ke /beranda dilakukan halaman login/register
// setelah getCurrentUser() memastikan sesi valid di DB. Jika dari cookie saja,
// cookie basi (sesi kedaluwarsa/dihapus dari DB) membuat loop:
// /beranda -> /login (tidak valid) -> /beranda (punya cookie) -> ...
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("session");
  const { pathname } = request.nextUrl;

  if (
    !hasSession &&
    (pathname.startsWith("/beranda") ||
      pathname.startsWith("/pengguna") ||
      pathname.startsWith("/mes") ||
      pathname.startsWith("/divisi"))
  ) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/beranda/:path*", "/pengguna/:path*", "/mes/:path*", "/divisi/:path*"],
};
