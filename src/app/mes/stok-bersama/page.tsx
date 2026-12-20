import { Boxes, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { poolStock, poolUnits } from "@/domain/pool";
import { PoolHistoryTable, type PoolRowView } from "@/features/mes/mes-tables";
import { byId } from "@/domain/util";
import { loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Stok Bersama — MES" };

export default async function StokBersamaPage() {
  const S = await loadSnapshotDb();
  const pool = poolStock(S.pool);
  const recent: PoolRowView[] = [...S.pool]
    .reverse()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      stage: r.stage,
      keyLabel: `${r.key || "—"}${r.baseCoat ? ` (${r.baseCoat})` : ""}`,
      qtyInput: r.qtyInput,
      qtyOk: r.qtyOk,
      qtyScrap: r.qtyScrap,
      operatorId: byId(S.operators, r.operatorId)?.name ?? r.operatorId,
      status: r.status,
    }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 lg:px-8">
      <PageHeader
        icon={Boxes}
        title="Stok Bersama"
        description="Saldo dan riwayat Buffing, Basecoat, dan Decal yang belum atas nama PO. Input dilakukan lewat menu Input per Tahap."
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Boxes className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">Saldo Saat Ini</h2>
        </div>
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Kelompok</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Buffing (belum dipakai Basecoat)</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{pool.buf}</TableCell>
              </TableRow>
              {Object.entries(pool.cat).map(([k, v]) => (
                <TableRow key={`cat-${k}`}>
                  <TableCell>Cat dasar “{k}”</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{v}</TableCell>
                </TableRow>
              ))}
              {Object.entries(pool.decal).map(([k, v]) => (
                <TableRow key={`decal-${k}`}>
                  <TableCell>Decal “{k}”</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{v}</TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableCell className="font-medium">Total unit stok bersama</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{poolUnits(pool)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">Entri Terakhir</h2>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada entri stok bersama"
            description="Entri stok bersama yang tersimpan akan tampil di sini."
          />
        ) : (
          <PoolHistoryTable rows={recent} />
        )}
      </section>
    </main>
  );
}
