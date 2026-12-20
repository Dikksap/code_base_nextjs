import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PenggunaTable } from "@/features/pengguna/pengguna-table";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Manajemen Pengguna" };

export default function PenggunaPage() {
  return (
    <Suspense
      fallback={<main className="flex-1 p-16 text-center opacity-70">Memuat…</main>}
    >
      <ManajemenPengguna />
    </Suspense>
  );
}

async function ManajemenPengguna() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/beranda");

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Manajemen Pengguna</h1>
          <p className="opacity-70">
            Tambah, ubah peran, dan hapus akun. Halaman ini hanya untuk admin.
          </p>
        </div>
        <Link href="/beranda" className="text-sm underline underline-offset-4">
          Kembali ke Beranda
        </Link>
      </header>

      <PenggunaTable currentUserId={user.id} />
    </main>
  );
}
