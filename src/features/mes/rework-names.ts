import { STAGES } from "@/domain/jadwal/realisasi";

export const procName = (id: string): string => STAGES.find((s) => s.pid === id)?.name ?? id;
