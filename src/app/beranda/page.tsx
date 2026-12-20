import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Beranda" };

export default function BerandaPage() {
  return (
    <Suspense
      fallback={<main className="flex-1 p-16 text-center opacity-70">Memuat…</main>}
    >
      <Beranda />
    </Suspense>
  );
}

async function Beranda() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Beranda</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/mes"
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            MES Produksi
          </Link>
          {user.role === "ADMIN" && (
            <Link
              href="/pengguna"
              className="rounded-lg border border-current/30 px-4 py-2 text-sm font-medium"
            >
              Manajemen Pengguna
            </Link>
          )}
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-lg border border-current/30 px-4 py-2 text-sm font-medium"
          >
            Keluar
          </button>
        </form>
      </header>

      <section className="space-y-2 rounded-lg border border-current/20 p-6">
        <p className="text-xl font-semibold">Halo, {user.name} 👋</p>
        <p className="opacity-70">{user.email}</p>
        <p className="text-sm opacity-70">
          Bergabung sejak{" "}
          {user.createdAt.toLocaleDateString("id-ID", { dateStyle: "long" })}
        </p>
      </section>
    </main>
  );
}
