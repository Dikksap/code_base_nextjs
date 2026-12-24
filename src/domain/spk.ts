/** Surat Perintah Kerja harian per divisi. */
import { STAGES, type DayRow, type StageName } from "./jadwal/realisasi";
import type { Snapshot } from "./types";

const STAGE_CODE: Record<StageName, string> = {
  Buffing: "BUF", Basecoat: "BSC", Decal: "DCL", Topcoat: "TOP", "QC 1": "QC1", Assembly: "ASM", "QC 2": "QC2",
};

export const formatSpkNumber = (format: string, stage: StageName, date: string, seq: number) =>
  format
    .replaceAll("{DIV}", STAGE_CODE[stage])
    .replaceAll("{YYYY}", date.slice(0, 4))
    .replaceAll("{MM}", date.slice(5, 7))
    .replaceAll("{NNN}", String(seq).padStart(3, "0"));

export const dayTarget = (rows: DayRow[], date: string, stage: StageName) =>
  rows.find((r) => r.day === date)?.target[stage] ?? 0;

export function operatorsFor(operators: Snapshot["operators"], stage: StageName) {
  const pid = STAGES.find((s) => s.name === stage)!.pid;
  return operators
    .filter((o) => o.active && o.processId === pid)
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "id"));
}
