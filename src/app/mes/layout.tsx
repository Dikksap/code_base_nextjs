import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MesNav } from "@/features/mes/mes-nav";
import { logout } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/session";

export default function MesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={<main className="flex-1 p-16 text-center opacity-70">Memuat…</main>}
    >
      <MesShell>{children}</MesShell>
    </Suspense>
  );
}

// Sesi dibaca di dalam Suspense (Cache Components); halaman anak baru
// dirender setelah pemeriksaan login di sini lolos.
async function MesShell({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-current/15">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/mes" className="text-base font-bold">
            MES Helm
          </Link>
          <MesNav isAdmin={user.role === "ADMIN"} />
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm opacity-70 sm:inline">
              {user.name} ({user.email})
            </span>
            <Link href="/beranda" className="text-sm underline underline-offset-4">
              Beranda
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="rounded-lg border border-current/30 px-3 py-1.5 text-sm font-medium"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
