import { Layers } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { productLabel } from "@/domain/rs";
import { WIP_STAGES, poolWipReport, wipByPo, type PoolLine } from "@/domain/laporan/wip";
import { num } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";

export const metadata = { title: "WIP Monitoring — MES" };

const lines = (rows: PoolLine[]) => rows.map((l) => [l.label, l.input, l.ok, l.scrap, l.out, l.waiting]);

export default async function WipPage() {
  const { S } = await loadPlanning();
  const byPo = wipByPo(S);
  const pool = poolWipReport(S.pool);
  const poWip = byPo.reduce((t, r) => t + r.total, 0);
  const poolHead = ["Masuk (input)", "Hasil OK", "Reject", "Sudah keluar", "WIP saat ini"];
  return (
    <Page>
      <PageHeader icon={Layers} title="WIP Monitoring" description={`Total WIP ${num(poWip + pool.total)} pcs: ${num(poWip)} atas nama PO dan ${num(pool.total)} di stok bersama.`} />
      <Report
        title="WIP per PO" csv="wip-per-po"
        head={["PO", "Batch", "Produk", ...WIP_STAGES.map((s) => s.label), "Rework Open", "Total WIP", "Posisi terakhir", "Status", "Target", "Qty Started", "Qty FG", "Selisih", "Cek saldo"]}
        rows={byPo.map((r) => [r.poId, r.batchId, productLabel(S, r.productId), ...r.stages, r.reworkOpen, r.total, r.position, r.status, r.target, r.started, r.fg, r.diff, r.check])}
      />
      <Report title="Stok bersama per tahap" csv="stok-bersama" head={["Tahap", ...poolHead]} rows={lines(pool.stages)} description={`Total WIP stok bersama ${num(pool.total)}. Cek rincian: ${pool.check}.`} />
      <Report title="Rincian Basecoat per cat dasar" head={["Cat dasar", ...poolHead]} rows={lines(pool.baseCoats)} />
      <Report title="Rincian Decal per kelompok decal" head={["Kelompok decal", "Cat dasar", ...poolHead]} rows={pool.decalGroups.map((l) => [l.label, l.extra ?? "-", l.input, l.ok, l.scrap, l.out, l.waiting])} />
    </Page>
  );
}
