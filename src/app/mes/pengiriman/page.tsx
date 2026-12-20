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
import { PengirimanForm } from "@/features/mes/pengiriman-form";
import { fgLots, loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Pengiriman — MES" };

export default async function PengirimanPage() {
  const S = await loadSnapshotDb();
  const lots = fgLots(S);
  const recent = [...S.ship].reverse().slice(0, 30);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Pengiriman</h1>
        <p className="opacity-70">
          Pengiriman parsial dari lot Finished Goods; jumlah kumulatif tidak
          boleh melebihi Qty FG lot tersebut.
        </p>
      </header>

      <PengirimanForm
        lots={lots}
        operators={S.operators.filter((o) => o.active)}
      />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Pengiriman Terakhir</h2>
        {recent.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada pengiriman.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>FG</TableHead>
                <TableHead>PO</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Tujuan</TableHead>
                <TableHead>Dokumen</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map((r) => (
                <TableRow key={r.id} className={r.status === "VOID" ? "opacity-60" : undefined}>
                  <TableCell className="font-mono text-xs">{r.id}</TableCell>
                  <TableCell>{fmtDate(r.timestamp)}</TableCell>
                  <TableCell className="font-mono text-xs">{r.fgId}</TableCell>
                  <TableCell>{r.poId}</TableCell>
                  <TableCell className="text-right">{r.qty}</TableCell>
                  <TableCell>{r.destination}</TableCell>
                  <TableCell>{r.docRef || "—"}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {r.status === "AKTIF" ? <CancelButton kind="ship" recordId={r.id} /> : null}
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
