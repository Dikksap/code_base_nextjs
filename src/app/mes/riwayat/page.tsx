import { Suspense } from "react";
import { ScrollText } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { inRange } from "@/domain/laporan/produksi";
import { labelAt } from "@/domain/rs";
import { byId } from "@/domain/util";
import { isDay, stamp } from "@/features/laporan/format";
import { FilterBar, Page, Report } from "@/features/laporan/report";
import { selectClass } from "@/features/mes/form-ui";
import { loadSnapshotDb, processName } from "@/features/mes/queries";
import { db } from "@/lib/db";

export const metadata = { title: "Riwayat & Log — MES" };

const KINDS = ["Produksi", "Perpindahan", "QC", "Stok Bersama", "Periksa Terima", "Finished Goods", "Pengiriman"] as const;

interface Entry {
  at: Date; kind: (typeof KINDS)[number]; id: string; poId: string; productId: string; stage: string;
  /** Tahap asal baris, penentu apakah ukuran sudah diketahui. */
  sizedBy: string; qty: number; ok: number | string; rework: number | string; scrap: number | string; operatorId: string; status: string; note: string;
}

export default function RiwayatPage({ searchParams }: { searchParams: Promise<{ jenis?: string; dari?: string; sampai?: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RiwayatContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RiwayatContent({ searchParams }: { searchParams: Promise<{ jenis?: string; dari?: string; sampai?: string }> }) {
  const q = await searchParams;
  const range = { from: isDay(q.dari), to: isDay(q.sampai) };
  const [S, logs] = await Promise.all([loadSnapshotDb(), db.auditLog.findMany({ orderBy: [{ at: "desc" }, { id: "desc" }] })]);
  const pn = (id: string) => processName(S, id);
  const blank = { ok: "", rework: "", scrap: "" };

  const entries: Entry[] = [
    ...S.prod.map((r): Entry => ({ at: r.timestamp, kind: "Produksi", id: r.id, poId: r.poId, productId: r.productId, stage: pn(r.processId), sizedBy: r.processId, qty: r.qtyInput, ok: r.qtyOk, rework: r.qtyRework, scrap: r.qtyScrap, operatorId: r.operatorId, status: r.status, note: r.note })),
    ...S.mov.map((r): Entry => ({ ...blank, at: r.timestamp, kind: "Perpindahan", id: r.id, poId: r.poId, productId: r.productId, stage: `${pn(r.fromProcess)} → ${pn(r.toProcess)}`, sizedBy: r.fromProcess, qty: r.qty, operatorId: r.operatorId, status: r.status, note: r.note })),
    ...S.qc.map((r): Entry => ({ at: r.timestamp, kind: "QC", id: r.id, poId: r.poId, productId: r.productId, stage: r.stage, sizedBy: r.stage, qty: r.qtyCheck, ok: r.qtyPass, rework: r.qtyRework, scrap: r.qtyScrap, operatorId: r.operatorId, status: r.status, note: r.note })),
    ...S.pool.map((r): Entry => ({ at: r.timestamp, kind: "Stok Bersama", id: r.id, poId: "", productId: "", stage: `${r.stage}${r.key ? ` · ${r.key}` : ""}`, sizedBy: r.stage, qty: r.qtyInput, ok: r.qtyOk, rework: "", scrap: r.qtyScrap, operatorId: r.operatorId, status: r.status, note: r.note })),
    ...S.checks.map((r): Entry => ({ at: r.timestamp, kind: "Periksa Terima", id: r.id, poId: "", productId: "", stage: `Hasil ${r.stage}${r.key ? ` · ${r.key}` : ""}`, sizedBy: r.stage, qty: r.qtyPass + r.qtyRework + r.qtyScrap, ok: r.qtyPass, rework: r.qtyRework, scrap: r.qtyScrap, operatorId: r.operatorId, status: r.status, note: r.note })),
    ...S.fg.map((r): Entry => ({ ...blank, at: r.timestamp, kind: "Finished Goods", id: r.id, poId: r.poId, productId: r.productId, stage: "Lolos QC 2", sizedBy: "QC 2", qty: r.qtyFg, operatorId: "", status: r.status, note: r.note })),
    ...S.ship.map((r): Entry => ({ ...blank, at: r.timestamp, kind: "Pengiriman", id: r.id, poId: r.poId, productId: r.productId, stage: r.destination, sizedBy: "QC 2", qty: r.qty, operatorId: "", status: r.status, note: r.note })),
  ]
    .filter((e) => (!q.jenis || e.kind === q.jenis) && inRange(e.at, range))
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id));

  return (
    <Page>
      <PageHeader
        icon={ScrollText}
        title="Riwayat & Log"
        description="Semua transaksi (termasuk yang dibatalkan) dan catatan audit. Pembatalan dilakukan dari halaman transaksinya."
      />
      <FilterBar>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">Jenis</span>
          <select name="jenis" defaultValue={q.jenis ?? ""} className={`${selectClass} min-w-40`}>
            <option value="">(Semua)</option>
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">Dari</span>
          <input type="date" name="dari" defaultValue={range.from} className={selectClass} />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">Sampai</span>
          <input type="date" name="sampai" defaultValue={range.to} className={selectClass} />
        </label>
      </FilterBar>
      <Report
        title="Riwayat transaksi"
        csv="riwayat-transaksi"
        head={["Waktu", "Jenis", "ID", "PO", "Produk", "Tahap / alur", "Jumlah", "OK / Lolos", "Rework", "Scrap", "Operator", "Status", "Keterangan"]}
        rows={entries.map((e) => [
          stamp(e.at), e.kind, e.id, e.poId, e.productId ? labelAt(S, e.productId, e.sizedBy) : "", e.stage, e.qty, e.ok, e.rework, e.scrap,
          e.operatorId ? (byId(S.operators, e.operatorId)?.name ?? e.operatorId) : "", e.status, e.note,
        ])}
        empty="Tidak ada transaksi pada filter ini."
      />
      <Report
        title="Log audit"
        description="Tidak mengikuti filter di atas."
        csv="log-audit"
        head={["Waktu", "Pengguna", "Aksi", "Record", "Alasan", "Detail"]}
        rows={logs.map((l) => [stamp(l.at), l.actor, l.action, l.record, l.reason, l.detail])}
        empty="Belum ada catatan audit."
      />
    </Page>
  );
}
