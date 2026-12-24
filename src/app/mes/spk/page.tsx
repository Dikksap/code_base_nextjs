import { Suspense } from "react";
import Link from "next/link";
import { ClipboardList, FilePlus2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmtDay } from "@/domain/jadwal/tanggal";
import { num } from "@/features/laporan/format";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Surat Perintah Kerja — MES" };

export default function SpkPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <SpkList />
    </Suspense>
  );
}

async function SpkList() {
  const [user, rows] = await Promise.all([
    getCurrentUser(),
    db.spk.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 200 }),
  ]);
  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={ClipboardList}
        title="Surat Perintah Kerja"
        description="SPK harian per divisi berdasarkan target produksi."
        actions={
          <>
            {user?.role === "ADMIN" ? (
              <Button asChild variant="outline">
                <Link href="/mes/spk/template">Template</Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link href="/mes/spk/baru">
                <FilePlus2 />
                Buat SPK
              </Link>
            </Button>
          </>
        }
      />
      {rows.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Belum ada SPK" description="SPK yang sudah terbit muncul di sini." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-muted-foreground">
              <tr>
                {["Nomor", "Tanggal", "Divisi", "Target", "Operator"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className="px-3 py-2 font-medium">
                    <Link href={`/mes/spk/${r.id}`} className="text-primary hover:underline">{r.number}</Link>
                  </td>
                  <td className="px-3 py-2">{fmtDay(r.date.toISOString().slice(0, 10))}</td>
                  <td className="px-3 py-2">{r.stage}</td>
                  <td className="px-3 py-2">{num(r.target)}</td>
                  <td className="px-3 py-2">{r.operators.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </main>
  );
}
