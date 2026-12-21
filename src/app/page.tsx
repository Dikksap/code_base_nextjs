import Link from "next/link";
import { ArrowRight, Boxes, Factory, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: Factory,
    title: "Produksi terintegrasi",
    description: "Catat produksi, perpindahan, QC, dan pengiriman dalam satu alur.",
  },
  {
    icon: ShieldCheck,
    title: "Konsistensi terjaga",
    description: "Validasi aturan bisnis dan saldo ledger otomatis di setiap transaksi.",
  },
  {
    icon: Boxes,
    title: "Stok & rework terpantau",
    description: "Pantau stok bersama serta penanganan rework dan scrap secara real-time.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="app-bar border-b bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
          <Brand />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Masuk</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register">Daftar</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 left-1/2 size-[32rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="relative mx-auto flex w-full max-w-3xl flex-col items-center gap-6 text-center">
          <Badge variant="info">Sistem Manajemen Produksi</Badge>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            MES Helm
          </h1>
          <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
            Kelola alur produksi helm dan windbreaker — dari bahan baku, QC,
            hingga pengiriman — dalam satu sistem yang rapi dan terpercaya.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/login">
                Masuk ke sistem
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/register">Buat akun</Link>
            </Button>
          </div>

          <div className="mt-10 grid w-full gap-4 sm:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-xl border bg-card p-5 text-left shadow-sm"
                >
                  <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" />
                  </div>
                  <p className="text-sm font-semibold">{feature.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
