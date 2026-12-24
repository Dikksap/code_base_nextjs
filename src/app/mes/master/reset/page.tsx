import { Suspense } from "react";
import { connection } from "next/server";
import { PageLoading } from "@/components/page-loading";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { resetPreview } from "@/features/mes/reset";
import { ResetForm } from "@/features/mes/reset-form";
import { db } from "@/lib/db";

export const metadata = { title: "Reset Data — Master MES" };

export default function ResetPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ResetContent />
    </Suspense>
  );
}

async function ResetContent() {
  await connection();
  const preview = await resetPreview(db);

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Mengosongkan data transaksi, seperti menu “Reset Semua Data (kecuali master)” di Excel. Produk, operator, warna,
        alasan, pengaturan jadwal dan kapasitas, catatan selisih, template SPK, akun, dan log audit tetap ada. Berbeda dari Excel, data harian per divisi ikut dihapus. Nomor transaksi
        mulai lagi dari 1.
      </p>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Data yang dihapus</TableHead>
              <TableHead className="text-right">Jumlah baris</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.map((p) => (
              <TableRow key={p.label}>
                <TableCell>{p.label}</TableCell>
                <TableCell className="text-right tabular-nums">{p.rows}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <ResetForm total={preview.reduce((t, p) => t + p.rows, 0)} />
    </section>
  );
}
