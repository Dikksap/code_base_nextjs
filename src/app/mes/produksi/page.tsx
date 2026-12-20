import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CancelButton } from "@/features/mes/cancel-button";
import { fmtDate } from "@/features/mes/form-ui";
import { ProduksiForm } from "@/features/mes/produksi-form";
import {
  loadSnapshotDb,
  openPoOptions,
  processName,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Input Produksi — MES" };

export default async function ProduksiPage() {
  const S = await loadSnapshotDb();
  const [reasons] = await Promise.all([reasonsByKind()]);
  const recent = [...S.prod].reverse().slice(0, 30);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Produksi</h1>
        <p className="opacity-70">
          Qty_Input harus sama dengan OK + Rework + Scrap. Operator harus
          bertugas di proses yang dipilih.
        </p>
      </header>

      <ProduksiForm
        pos={openPoOptions(S)}
        products={S.products}
        processes={S.processes.filter(
          (p) => p.active && p.kind === "Produksi" && p.id !== "P10",
        )}
        operators={S.operators.filter((o) => o.active)}
        reasons={reasons}
      />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Produksi Terakhir</h2>
        {recent.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada transaksi produksi.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>PO</TableHead>
                <TableHead>Proses</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead className="text-right">Input/OK/RW/SC</TableHead>
                <TableHead>Keterangan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map((r) => (
                <TableRow key={r.id} className={r.status === "VOID" ? "opacity-60" : undefined}>
                  <TableCell className="font-mono text-xs">{r.id}</TableCell>
                  <TableCell>{fmtDate(r.timestamp)}</TableCell>
                  <TableCell>{r.poId}</TableCell>
                  <TableCell>{processName(S, r.processId)}</TableCell>
                  <TableCell>{r.operatorId}</TableCell>
                  <TableCell className="text-right">
                    {r.qtyInput}/{r.qtyOk}/{r.qtyRework}/{r.qtyScrap}
                  </TableCell>
                  <TableCell>{r.note || "—"}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {r.status === "AKTIF" ? <CancelButton kind="prod" recordId={r.id} /> : null}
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
