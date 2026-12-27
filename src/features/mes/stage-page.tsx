import { Suspense } from "react";
import { Factory } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { poolCauses } from "@/domain/check";
import { CHECKER, poolWaiting } from "@/domain/pool";
import { colorMap, stageOptions } from "@/domain/stage";
import type { PoolStage } from "@/domain/types";
import { loadPlanning } from "@/features/laporan/queries";
import { colorsList, reasonsByKind, reworkQueue, stageTarget } from "./queries";
import { CheckForm } from "./check-form";
import { fmtDate } from "./form-ui";
import { ReworkQueue } from "./rework-queue";
import { StageForm } from "./stage-form";

const DESCRIPTIONS: Record<string, string> = {
  P01: "Hasil Buffing masuk stok bersama dan belum dibedakan produk.",
  P02: "Basecoat memakai stok Buffing. Hasilnya masuk stok bersama per cat dasar.",
  P03: "Decal dipasang pada stok cat dasar. Hasilnya masuk stok bersama per decal.",
  P04: "Stok decal diikat ke PO menurut peringkat jadwal. Riwayat Buffing sampai Decal tercatat otomatis.",
  P06: "Unit lolos QC 1 dibagi ke PO menurut peringkat jadwal. Perpindahan ke dan dari Assembly tercatat otomatis.",
};

export function StagePage({ proc }: { proc: string }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <StageContent proc={proc} />
    </Suspense>
  );
}

async function StageContent({ proc }: { proc: string }) {
  const [p, colors, reasons] = await Promise.all([loadPlanning(), colorsList(), reasonsByKind()]);
  const options = stageOptions(p.S, colorMap(colors), proc);
  const target = stageTarget(p, proc);
  // Divisi yang hasilnya diperiksa di halaman ini (Basecoat, Decal, Topcoat).
  const maker = (Object.keys(CHECKER) as PoolStage[]).find((s) => CHECKER[s] === proc);
  const lots = maker
    ? poolWaiting(p.S).filter((l) => l.stage === maker).map((l) => ({ stage: l.stage, key: l.key, qty: l.qty, age: fmtDate(l.oldestAt), causes: poolCauses(l.stage) }))
    : [];
  const recent = maker
    ? p.S.checks.filter((c) => c.stage === maker).slice(-10).reverse().map((c) => ({
        id: c.id, at: fmtDate(c.timestamp), key: c.key, active: c.status === "AKTIF",
        summary: `lolos ${c.qtyPass}, rework ${c.qtyRework}, scrap ${c.qtyScrap}`,
      }))
    : [];

  return (
    <main className={pageContainerClass}>
      <PageHeader icon={Factory} title={options.title} description={DESCRIPTIONS[proc]} />
      {maker ? <CheckForm from={maker} lots={lots} operators={options.operators} reasons={reasons} recent={recent} /> : null}
      <StageForm proc={proc} options={options} reasons={reasons} target={target} />
      <ReworkQueue proc={proc} items={reworkQueue(p.S, proc, new Date(`${p.today}T05:00:00Z`))} operators={options.operators} reasons={reasons} />
    </main>
  );
}
