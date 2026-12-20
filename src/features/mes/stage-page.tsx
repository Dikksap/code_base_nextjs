import { Factory } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { colorMap, stageOptions } from "@/domain/stage";
import { colorsList, loadSnapshotDb, reasonsByKind } from "./queries";
import { StageForm } from "./stage-form";

const DESCRIPTIONS: Record<string, string> = {
  P01: "Hasil Buffing masuk stok bersama dan belum dibedakan produk.",
  P02: "Basecoat memakai stok Buffing. Hasilnya masuk stok bersama per cat dasar.",
  P03: "Decal dipasang pada stok cat dasar. Hasilnya masuk stok bersama per decal.",
  P04: "Stok decal diikat ke PO menurut peringkat jadwal. Riwayat Buffing sampai Decal tercatat otomatis.",
  P06: "Unit lolos QC 1 dibagi ke PO menurut peringkat jadwal. Perpindahan ke dan dari Assembly tercatat otomatis.",
};

export async function StagePage({ proc }: { proc: string }) {
  const [S, colors, reasons] = await Promise.all([loadSnapshotDb(), colorsList(), reasonsByKind()]);
  const options = stageOptions(S, colorMap(colors), proc);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-8 lg:px-8">
      <PageHeader icon={Factory} title={options.title} description={DESCRIPTIONS[proc]} />
      <StageForm proc={proc} options={options} reasons={reasons} />
    </main>
  );
}
