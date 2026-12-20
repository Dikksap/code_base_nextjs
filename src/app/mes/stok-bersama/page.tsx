import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { poolStock, poolUnits } from "@/domain/pool";
import { fmtDate } from "@/features/mes/form-ui";
import { PoolForm } from "@/features/mes/pool-form";
import {
  colorsList,
  loadSnapshotDb,
} from "@/features/mes/queries";

export const metadata = { title: "Stok Bersama — MES" };

export default async function StokBersamaPage() {
  const S = await loadSnapshotDb();
  const [colors] = await Promise.all([colorsList()]);
  const pool = poolStock(S.pool);
  const recent = [...S.pool].reverse().slice(0, 30);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Stok Bersama</h1>
        <p className="opacity-70">
          Buffing/Basecoat/Decal yang belum atas nama PO; Topcoat terikat PO
          lewat produksi P04. Saldo di bawah dihitung dari entri aktif.
        </p>
      </header>

      <PoolForm
        operators={S.operators.filter((o) => o.active)}
        colors={colors}
      />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Saldo Saat Ini</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kelompok</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Buffing (belum dipakai Basecoat)</TableCell>
              <TableCell className="text-right font-semibold">{pool.buf}</TableCell>
            </TableRow>
            {Object.entries(pool.cat).map(([k, v]) => (
              <TableRow key={`cat-${k}`}>
                <TableCell>Cat dasar “{k}”</TableCell>
                <TableCell className="text-right font-semibold">{v}</TableCell>
              </TableRow>
            ))}
            {Object.entries(pool.decal).map(([k, v]) => (
              <TableRow key={`decal-${k}`}>
                <TableCell>Decal “{k}”</TableCell>
                <TableCell className="text-right font-semibold">{v}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell>Total unit stok bersama</TableCell>
              <TableCell className="text-right font-semibold">{poolUnits(pool)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Entri Terakhir</h2>
        {recent.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada entri stok bersama.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>Tahap</TableHead>
                <TableHead>Key / Cat dasar</TableHead>
                <TableHead className="text-right">Input/OK/Scrap</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map((r) => (
                <TableRow key={r.id} className={r.status === "VOID" ? "opacity-60" : undefined}>
                  <TableCell className="font-mono text-xs">{r.id}</TableCell>
                  <TableCell>{fmtDate(r.timestamp)}</TableCell>
                  <TableCell>{r.stage}</TableCell>
                  <TableCell>{r.key || "—"}{r.baseCoat ? ` (${r.baseCoat})` : ""}</TableCell>
                  <TableCell className="text-right">
                    {r.qtyInput}/{r.qtyOk}/{r.qtyScrap}
                  </TableCell>
                  <TableCell>{r.operatorId}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </main>
  );
}
