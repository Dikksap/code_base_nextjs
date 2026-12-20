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
import { PerpindahanForm } from "@/features/mes/perpindahan-form";
import {
  loadSnapshotDb,
  movementCandidates,
  openPoOptions,
  processName,
} from "@/features/mes/queries";

export const metadata = { title: "Input Perpindahan — MES" };

export default async function PerpindahanPage({
  searchParams,
}: {
  searchParams: Promise<{ po?: string }>;
}) {
  const { po: poParam } = await searchParams;
  const S = await loadSnapshotDb();
  const pos = openPoOptions(S);
  const selectedPo = pos.find((p) => p.id === poParam) ?? pos[0] ?? null;
  const candidates = selectedPo ? movementCandidates(S, selectedPo.id) : [];
  const productLabels: Record<string, string> = {};
  for (const p of S.products) productLabels[p.id] = productLabel(S, p.id);
  const processNames: Record<string, string> = {};
  for (const p of S.processes) processNames[p.id] = p.name;
  const recent = [...S.mov].reverse().slice(0, 30);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Perpindahan</h1>
        <p className="opacity-70">
          Alur ditentukan referensi: NORMAL ke proses berikutnya, REWORK ke
          P10, RETURN dari Rework kembali ke QC 1 (otomatis menutup rework).
        </p>
      </header>

      <PerpindahanForm
        pos={pos}
        selectedPo={selectedPo}
        candidates={candidates}
        operators={S.operators.filter((o) => o.active)}
        productLabels={productLabels}
        processNames={processNames}
      />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Perpindahan Terakhir</h2>
        {recent.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada perpindahan.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>PO</TableHead>
                <TableHead>Alur</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead>Ref</TableHead>
                <TableHead className="text-right">Qty</TableHead>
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
                  <TableCell>
                    {processName(S, r.fromProcess)} → {processName(S, r.toProcess)}
                  </TableCell>
                  <TableCell>{r.type}</TableCell>
                  <TableCell className="font-mono text-xs">{r.refId}</TableCell>
                  <TableCell className="text-right">{r.qty}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {r.status === "AKTIF" ? <CancelButton kind="mov" recordId={r.id} /> : null}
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
