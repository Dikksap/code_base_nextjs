import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Settings2 } from "lucide-react";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { MasterNav } from "@/features/mes/master-nav";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Master MES" };

export default function MasterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Memuat…
        </div>
      }
    >
      <MasterShell>{children}</MasterShell>
    </Suspense>
  );
}

async function MasterShell({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/beranda");

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={Settings2}
        title="Master MES"
        description="Produk, operator, PO, pemetaan warna, dan pilihan alasan/penanganan. Halaman ini hanya untuk admin."
      />
      <MasterNav />
      {children}
    </main>
  );
}
