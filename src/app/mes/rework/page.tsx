import { poolOrigin, poolRejectedAt } from "@/domain/pool";
import { Suspense } from "react";
import { History, RotateCcw, Wrench } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { cardLots, isCard } from "@/domain/rework";
import { rsOpen, rsStatus } from "@/domain/rs";
import {
  RsLogTable,
  RshHistoryTable,
  type RsLogRowView,
  type RshRowView,
} from "@/features/mes/mes-tables";
import { PenangananForm } from "@/features/mes/penanganan-form";
import { ReworkCards } from "@/features/mes/rework-cards";
import {
  loadSnapshotDb,
  reasonsByKind,
} from "@/features/mes/queries";

export const metadata = { title: "Rework & Scrap — MES" };

export default function ReworkPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ReworkContent />
    </Suspense>
  );
}

async function ReworkContent() {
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
  const cards = S.rs
    .filter((r) => r.status === "AKTIF" && isCard(r))
    .flatMap((r) => {
      const lots = cardLots(S, r);
      return lots.length ? [{ id: r.id, poId: r.poId, label: r.productLabel || poolOrigin(S, r), rejectStage: r.poId ? r.stage : poolRejectedAt(S, r), lots }] : [];
    });
  const steps = [...S.rws].reverse().slice(0, 30);
  const recentRs: RsLogRowView[] = [...S.rs]
    .reverse()
    .slice(0, 30)
    .map((r) => {
      const st = rsStatus(S, r);
      return {
        id: r.id,
        kind: r.kind,
        stagePo: `${r.stage} • ${r.poId || "—"}`,
        productLabel: r.productLabel,
        reason: r.reason,
        handling: r.handling,
        done: st.done,
        qty: r.qty,
        progressStatus: st.status,
        status: r.status,
      };
    });
  const recentRsh: RshRowView[] = [...S.rsh]
    .reverse()
    .slice(0, 30)
    .map((r) => ({
      id: r.id,
      timestamp: r.timestamp.toISOString(),
      rsId: r.rsId,
      qtyDone: r.qtyDone,
      result: r.result,
      refMovementId: r.refMovementId,
      status: r.status,
    }));

  return (
    <main className={pageContainerClass}>
      <PageHeader
        icon={RotateCcw}
        title="Rework & Scrap"
        description="Rework dikerjakan lewat Antrean rework di halaman tiap divisi dan QC. Rework lama tanpa kartu tetap diselesaikan lewat Perpindahan. Scrap ditutup lewat penanganan di sini."
      />

      <ReworkCards cards={cards} steps={steps} />

      <PenangananForm
        openScrap={openScrap}
        operators={S.operators.filter((o) => o.active)}
        handlingSuggestions={reasons.SCRAP_HANDLING}
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold tracking-tight">Log Rework/Scrap Terakhir</h2>
        </div>
        {recentRs.length === 0 ? (
          <EmptyState
            icon={History}
            title="Belum ada log rework/scrap"
            description="Log rework dan scrap dari transaksi produksi/QC akan tampil di sini."
          />
        ) : (
          <RsLogTable rows={recentRs} />
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Wrench className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold tracking-tight">Riwayat Penanganan Terakhir</h2>
        </div>
        {recentRsh.length === 0 ? (
          <EmptyState
            icon={Wrench}
            title="Belum ada riwayat penanganan"
            description="Penanganan scrap yang tersimpan akan tampil di sini."
          />
        ) : (
          <RshHistoryTable rows={recentRsh} />
        )}
      </section>
    </main>
  );
}
