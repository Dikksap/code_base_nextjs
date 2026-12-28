import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { Boxes, History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { poolOut, poolStatus, poolWipReport, type PoolLine } from "@/domain/laporan/wip";
import { colorLabel } from "@/domain/rs";
import { num, stamp } from "@/features/laporan/format";
import { Report } from "@/features/laporan/report";
import { PoolHistoryTable, type PoolRowView } from "@/features/mes/mes-tables";
import { byId } from "@/domain/util";
import { loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Stok Bersama — MES" };

const HEAD = ["Status", "Ready (menunggu)", "Sudah keluar", "Hasil OK", "Masuk", "Reject", "Belum lolos"];
const cells = (l: PoolLine) => [poolStatus(l), l.waiting, l.out, l.ok, l.input, l.scrap, l.held];

export default function StokBersamaPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StokBersamaContent />
    </Suspense>
  );
}

async function StokBersamaContent() {
  const S = await loadSnapshotDb();
  const report = poolWipReport(S);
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
    <main className={pageContainerClass}>
      <PageHeader
        icon={Boxes}
        title="WIP Stok Bersama"
        description="Buffing, Basecoat, dan Decal yang belum atas nama PO: mana yang ready dan mana yang sudah keluar. Input lewat menu Input per Tahap."
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[...report.stages.map((l) => ({ label: `Ready setelah ${l.label}`, value: l.waiting, hint: `${num(l.out)} sudah keluar` })),
          { label: "Total ready", value: report.stages.reduce((t, l) => t + l.waiting, 0), hint: "unit siap dipakai" }].map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{num(t.value)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <Report
        title="Per tahap"
        description={`Ready = hasil OK yang belum dipakai tahap berikutnya. Cek rincian: ${report.check}.`}
        csv="stok-bersama-tahap"
        head={["Tahap", ...HEAD]}
        rows={report.stages.map((l) => [l.label, ...cells(l)])}
      />
      <Report title="Basecoat per cat dasar" csv="stok-basecoat" head={["Cat dasar", ...HEAD]} rows={report.baseCoats.map((l) => [l.label, ...cells(l)])} />
      <Report title="Decal per kelompok decal" csv="stok-decal" head={["Kelompok decal", "Cat dasar", ...HEAD]} rows={report.decalGroups.map((l) => [l.label, l.extra ?? "-", ...cells(l)])} />
      <Report
        title="Sudah keluar ke PO (lewat Topcoat)"
        csv="stok-keluar"
        head={["Waktu", "Kelompok decal", "PO", "Batch", "Produk", "Jumlah"]}
        rows={poolOut(S).map((o) => [stamp(o.at), o.decal, o.poId, o.batchId, colorLabel(S, o.productId), o.qty])}
        empty="Belum ada stok yang diikat ke PO."
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold tracking-tight">Entri Terakhir</h2>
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
