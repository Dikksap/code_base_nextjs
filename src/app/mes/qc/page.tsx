import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { productLabel } from "@/domain/rs";
import { CancelButton } from "@/features/mes/cancel-button";
import { fmtDate } from "@/features/mes/form-ui";
import { QcForm } from "@/features/mes/qc-form";
import {
  loadSnapshotDb,
  openPoOptions,
  qcCandidates,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Input QC — MES" };

export default async function QcPage({
  searchParams,
}: {
  searchParams: Promise<{ po?: string }>;
}) {
  const { po: poParam } = await searchParams;
  const S = await loadSnapshotDb();
  const [reasons] = await Promise.all([reasonsByKind()]);
  const pos = openPoOptions(S);
  const selectedPo = pos.find((p) => p.id === poParam) ?? pos[0] ?? null;
  const productLabels: Record<string, string> = {};
  for (const p of S.products) productLabels[p.id] = productLabel(S, p.id);
  const recent = [...S.qc].reverse().slice(0, 30);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Quality Control</h1>
        <p className="opacity-70">
          Qty_Check harus sama dengan Pass + Rework + Scrap. QC 1 memeriksa
          Topcoat dan hasil RETURN; QC 2 memeriksa Assembly dan Qty Pass-nya
          otomatis menjadi Finished Goods.
        </p>
      </header>

      <QcForm
        pos={pos}
        selectedPo={selectedPo}
        candidatesByStage={{
          "QC 1": selectedPo ? qcCandidates(S, selectedPo.id, "QC 1") : [],
          "QC 2": selectedPo ? qcCandidates(S, selectedPo.id, "QC 2") : [],
        }}
        operators={S.operators.filter((o) => o.active)}
        productLabels={productLabels}
        reasons={reasons}
      />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">QC Terakhir</h2>
        {recent.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada transaksi QC.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>PO</TableHead>
                <TableHead>Tahap</TableHead>
                <TableHead>Ref</TableHead>
                <TableHead className="text-right">Check/Pass/RW/SC</TableHead>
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
                  <TableCell>{r.stage}</TableCell>
                  <TableCell className="font-mono text-xs">{r.refId}</TableCell>
                  <TableCell className="text-right">
                    {r.qtyCheck}/{r.qtyPass}/{r.qtyRework}/{r.qtyScrap}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {r.status === "AKTIF" ? <CancelButton kind="qc" recordId={r.id} /> : null}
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
