import { Suspense } from "react";
import { Factory, RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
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

/** `part`: hanya satu bagian (tab halaman divisi). Tanpa `part`, semua bagian tampil. */
export type StagePart = "periksa" | "input" | "rework";

export function StagePage({ proc, part }: { proc: string; part?: StagePart }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <StageContent proc={proc} part={part} />
    </Suspense>
  );
}

async function StageContent({ proc, part }: { proc: string; part?: StagePart }) {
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

  const queue = reworkQueue(p.S, proc, new Date(`${p.today}T05:00:00Z`));
  const name = options.title.replace("Input ", "");
  const title = part === "periksa" ? `Periksa hasil ${maker}` : part === "rework" ? `Rework ${name}` : options.title;
  const show = (x: StagePart) => !part || part === x;
  // Kartu yang kembali untuk diperiksa ulang dikerjakan di bagian rework.
  const reinspect = queue.filter((q) => q.inspection).reduce((t, q) => t + q.qty, 0);

  return (
    <main className={pageContainerClass}>
      <PageHeader icon={Factory} title={title} description={!part || part === "input" ? DESCRIPTIONS[proc] : undefined} />
      {maker && show("periksa") ? <CheckForm from={maker} lots={lots} operators={options.operators} reasons={reasons} recent={recent} /> : null}
      {part === "periksa" && reinspect > 0 ? <p className="text-sm font-medium">{reinspect} pcs hasil rework menunggu diperiksa ulang di tab Rework.</p> : null}
      {show("input") ? <StageForm proc={proc} options={options} reasons={reasons} target={target} /> : null}
      {show("rework") ? <ReworkQueue proc={proc} items={queue} operators={options.operators} reasons={reasons} /> : null}
      {part === "rework" && !queue.length ? <EmptyState icon={RotateCcw} title="Tidak ada antrean rework" description="Helm yang dikirim ke divisi ini untuk dikerjakan ulang muncul di sini." /> : null}
    </main>
  );
}
