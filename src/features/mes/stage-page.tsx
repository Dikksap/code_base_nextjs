import { Suspense } from "react";
import { Factory } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { colorMap, stageOptions } from "@/domain/stage";
import { loadPlanning } from "@/features/laporan/queries";
import { colorsList, reasonsByKind, reworkQueue, stageTarget } from "./queries";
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

  return (
    <main className={pageContainerClass}>
      <PageHeader icon={Factory} title={options.title} description={DESCRIPTIONS[proc]} />
      <StageForm proc={proc} options={options} reasons={reasons} target={target} />
      <ReworkQueue proc={proc} items={reworkQueue(p.S, proc, new Date(`${p.today}T05:00:00Z`))} operators={options.operators} reasons={reasons} />
    </main>
  );
}
