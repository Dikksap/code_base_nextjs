import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowLeft, Users } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { PenggunaTable } from "@/features/pengguna/pengguna-table";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Manajemen Pengguna" };

export default function PenggunaPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-16 text-sm text-muted-foreground">
          Memuat…
        </main>
      }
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
    <div className="flex min-h-screen flex-col">
      <header className="app-bar sticky top-0 z-40 border-b bg-card/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1800px] items-center justify-between gap-4 px-4 sm:px-5 lg:px-6 xl:px-8">
          <Brand href="/beranda" />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm">
              <Link href="/beranda">
                <ArrowLeft />
                Beranda
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className={pageContainerClass}>
        <PageHeader
          icon={Users}
          title="Manajemen Pengguna"
          description="Tambah, ubah peran, dan hapus akun. Halaman ini hanya untuk admin."
        />
        <PenggunaTable currentUserId={user.id} />
      </main>
    </div>
  );
}
