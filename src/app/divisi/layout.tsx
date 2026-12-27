import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, LogOut } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/session";

export default function DivisiLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Memuat…
        </div>
      }
    >
      <DivisiShell>{children}</DivisiShell>
    </Suspense>
  );
}

// Sama seperti layout MES: halaman anak baru dirender setelah login lolos.
async function DivisiShell({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <header className="app-bar sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b bg-card/85 px-4 backdrop-blur print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link href="/divisi">
            <ArrowLeft />
            Divisi
          </Link>
        </Button>
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm text-muted-foreground">{user.name}</span>
          <ThemeToggle />
          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              <LogOut />
              Keluar
            </Button>
          </form>
        </div>
      </header>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
