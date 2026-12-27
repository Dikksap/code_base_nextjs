import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight, Factory, LogOut, ShieldCheck, Smartphone, Users } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Beranda" };

export default function BerandaPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-16 text-sm text-muted-foreground">
          Memuat…
        </main>
      }
    >
      <Beranda />
    </Suspense>
  );
}

async function Beranda() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="app-bar sticky top-0 z-40 border-b bg-card/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1800px] items-center justify-between gap-4 px-4 sm:px-5 lg:px-6 xl:px-8">
          <Brand href="/beranda" />
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {initials}
              </span>
              <span className="max-w-48 truncate text-sm font-medium">{user.name}</span>
            </div>
            <ThemeToggle />
            <form action={logout}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut />
                Keluar
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1800px] flex-1 space-y-5 px-4 py-5 sm:px-5 lg:px-6 xl:px-8">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-base font-semibold text-primary">
                {initials}
              </span>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                    Halo, {user.name}
                  </h1>
                  <Badge variant={user.role === "ADMIN" ? "info" : "secondary"}>
                    {user.role === "ADMIN" ? "Admin" : "Pengguna"}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">{user.email}</p>
                <p className="text-xs text-muted-foreground">
                  Bergabung sejak{" "}
                  {user.createdAt.toLocaleDateString("id-ID", { dateStyle: "long" })}
                </p>
              </div>
            </div>
            <Button asChild className="shrink-0">
              <Link href="/mes">
                Buka MES Produksi
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </Card>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Akses Cepat</h2>
            <p className="text-sm text-muted-foreground">
              Pilih menu yang ingin Anda buka.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <Card className="flex flex-col">
              <CardHeader className="flex-row items-start gap-4 space-y-0">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Factory className="size-4" />
                </div>
                <div className="space-y-1">
                  <CardTitle>MES Produksi</CardTitle>
                  <CardDescription>
                    Dashboard produksi, input produksi, perpindahan, QC, pengiriman,
                    rework &amp; scrap, dan stok bersama.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="mt-auto">
                <Button asChild>
                  <Link href="/mes">
                    Buka Dashboard MES
                    <ArrowRight />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="flex flex-col">
              <CardHeader className="flex-row items-start gap-4 space-y-0">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Smartphone className="size-4" />
                </div>
                <div className="space-y-1">
                  <CardTitle>Halaman Divisi</CardTitle>
                  <CardDescription>
                    Halaman kerja tiap divisi untuk dipakai lewat HP.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="mt-auto">
                <Button asChild variant="outline">
                  <Link href="/divisi">
                    Pilih Divisi
                    <ArrowRight />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {user.role === "ADMIN" && (
              <Card className="flex flex-col">
                <CardHeader className="flex-row items-start gap-4 space-y-0">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Users className="size-4" />
                  </div>
                  <div className="space-y-1">
                    <CardTitle>Manajemen Pengguna</CardTitle>
                    <CardDescription>
                      Tambah, ubah peran, dan kelola akun pengguna sistem.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="mt-auto">
                  <Button asChild variant="outline">
                    <Link href="/pengguna">
                      Kelola Pengguna
                      <ArrowRight />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card className="flex flex-col">
              <CardHeader className="flex-row items-start gap-4 space-y-0">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="size-4" />
                </div>
                <div className="space-y-1">
                  <CardTitle>Informasi Akun</CardTitle>
                  <CardDescription>
                    Akun Anda aktif dan memiliki akses{" "}
                    {user.role === "ADMIN" ? "administrator penuh" : "operator produksi"}.
                  </CardDescription>
                </div>
              </CardHeader>
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
