/** Tipe pengaturan jadwal & kapasitas (sheet PENGATURAN_JADWAL / FORM_KAPASITAS). */
export const DIVISIONS = [
  { key: "BUFFING", label: "Buffing" },
  { key: "BASECOAT", label: "Basecoat" },
  { key: "DECAL_MOTIF", label: "Decal - varian Motif" },
  { key: "DECAL_SOLID", label: "Decal - varian Solid" },
  { key: "TOPCOAT", label: "Topcoat" },
  { key: "QC1", label: "QC 1" },
  { key: "ASSEMBLY", label: "Assembly" },
  { key: "QC2", label: "QC 2" },
] as const;
export type DivisionKey = (typeof DIVISIONS)[number]["key"];

export interface ScheduleSettings {
  startDate: string; // YYYY-MM-DD
  bufferWorkdays: number;
  handoffWorkdays: number;
  dryAfterBasecoat: number;
  dryAfterTopcoat: number;
  colorChangeMinutes: number;
  workHoursPerDay: number;
  overallYield: number;
}

export interface DivisionInput {
  key: DivisionKey;
  legacyCapacity: number;
  workers: number | null;
  minutesPerUnit: number | null;
  lossMinutesPerDay: number | null;
  rejectPct: number | null; // pecahan 0..1
  waitHours: number | null;
  knownCapacity: number | null;
  note: string;
}

export interface CapacityForm {
  useForm: boolean;
  effectiveHours: number | null;
  changeoverMinutes: number | null;
}

export const DEFAULT_SETTINGS: ScheduleSettings = {
  startDate: "2026-12-01",
  bufferWorkdays: 2,
  handoffWorkdays: 2,
  dryAfterBasecoat: 1,
  dryAfterTopcoat: 1,
  colorChangeMinutes: 30,
  workHoursPerDay: 8,
  overallYield: 0.9,
};

const LEGACY: Record<DivisionKey, number> = {
  BUFFING: 196, BASECOAT: 187, DECAL_MOTIF: 80, DECAL_SOLID: 144,
  TOPCOAT: 148, QC1: 144, ASSEMBLY: 144, QC2: 144,
};

export const defaultDivision = (key: DivisionKey): DivisionInput => ({
  key, legacyCapacity: LEGACY[key], workers: null, minutesPerUnit: null,
  lossMinutesPerDay: null, rejectPct: null, waitHours: null, knownCapacity: null, note: "",
});
