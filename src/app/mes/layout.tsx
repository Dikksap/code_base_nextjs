import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Home, LogOut } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { MesMobileNav, MesSidebarNav } from "@/features/mes/mes-nav";
import { getCurrentUser } from "@/lib/session";

export default function MesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Memuat…
        </div>
      }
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

  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U";

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside className="app-bar sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-card lg:flex print:hidden">
        <div className="flex h-14 items-center justify-between border-b px-4">
          <Brand href="/mes" />
          <ThemeToggle />
        </div>
        <MesSidebarNav isAdmin={user.role === "ADMIN"} />
        <div className="space-y-2 border-t p-2.5">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-1">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{user.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button asChild variant="outline" size="sm">
              <Link href="/beranda">
                <Home />
                Beranda
              </Link>
            </Button>
            <form action={logout}>
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut />
                Keluar
              </Button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="app-bar sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-card/85 px-4 backdrop-blur lg:hidden print:hidden">
          <Brand href="/mes" />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <MesMobileNav
              isAdmin={user.role === "ADMIN"}
              userName={user.name}
              userEmail={user.email}
            />
          </div>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
