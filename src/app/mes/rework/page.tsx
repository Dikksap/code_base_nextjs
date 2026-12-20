import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { rsOpen, rsStatus } from "@/domain/rs";
import { CancelButton } from "@/features/mes/cancel-button";
import { fmtDate } from "@/features/mes/form-ui";
import { PenangananForm } from "@/features/mes/penanganan-form";
import {
  loadSnapshotDb,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Rework & Scrap — MES" };

export default async function ReworkPage() {
  const S = await loadSnapshotDb();
  const [reasons] = await Promise.all([reasonsByKind()]);
  const openScrap = rsOpen(S, "Scrap").map(({ row, left }) => ({
    id: row.id,
    label: row.productLabel,
    poId: row.poId,
    stage: row.stage,
    qty: Number(row.qty),
    left,
    reason: row.reason,
    handling: row.handling,
  }));
  const recentRs = [...S.rs].reverse().slice(0, 30);
  const recentRsh = [...S.rsh].reverse().slice(0, 30);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Rework &amp; Scrap</h1>
        <p className="opacity-70">
          Scrap ditutup lewat penanganan di sini. Rework selesai otomatis
          saat unitnya dikembalikan ke QC 1 lewat{" "}
          <Link href="/mes/perpindahan" className="underline underline-offset-4">
            Input Perpindahan (RETURN)
          </Link>
          .
        </p>
      </header>

      <PenangananForm
        openScrap={openScrap}
        operators={S.operators.filter((o) => o.active)}
        handlingSuggestions={reasons.SCRAP_HANDLING}
      />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Log Rework/Scrap Terakhir</h2>
        {recentRs.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada log rework/scrap.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Jenis</TableHead>
                <TableHead>Tahap / PO</TableHead>
                <TableHead>Alasan</TableHead>
                <TableHead>Penanganan</TableHead>
                <TableHead className="text-right">Progres</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentRs.map((r) => {
                const st = rsStatus(S, r);
                return (
                  <TableRow key={r.id} className={r.status === "VOID" ? "opacity-60" : undefined}>
                    <TableCell className="font-mono text-xs">{r.id}</TableCell>
                    <TableCell>
                      <Badge variant={r.kind === "Scrap" ? "destructive" : "secondary"}>{r.kind}</Badge>
                    </TableCell>
                    <TableCell>
                      {r.stage} • {r.poId || "—"}
                      <div className="text-xs opacity-70">{r.productLabel}</div>
                    </TableCell>
                    <TableCell>{r.reason}</TableCell>
                    <TableCell>{r.handling}</TableCell>
                    <TableCell className="text-right">
                      {st.done}/{r.qty} ({st.status})
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Riwayat Penanganan Terakhir</h2>
        {recentRsh.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada riwayat penanganan.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Waktu</TableHead>
                <TableHead>RS</TableHead>
                <TableHead className="text-right">Qty selesai</TableHead>
                <TableHead>Hasil</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentRsh.map((r) => (
                <TableRow key={r.id} className={r.status === "VOID" ? "opacity-60" : undefined}>
                  <TableCell className="font-mono text-xs">{r.id}</TableCell>
                  <TableCell>{fmtDate(r.timestamp)}</TableCell>
                  <TableCell className="font-mono text-xs">{r.rsId}</TableCell>
                  <TableCell className="text-right">{r.qtyDone}</TableCell>
                  <TableCell>
                    {r.result}
                    {r.refMovementId ? (
                      <span className="block text-xs opacity-70">otomatis dari {r.refMovementId}</span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.status === "AKTIF" ? "outline" : "destructive"}>{r.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {r.status === "AKTIF" && !r.refMovementId ? (
                      <CancelButton kind="rsh" recordId={r.id} />
                    ) : null}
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
