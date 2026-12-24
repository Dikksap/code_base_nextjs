import { DIVISIONS, defaultDivision, type CapacityForm, type DivisionInput, type DivisionKey, type ScheduleSettings } from "./types";

export interface DivisionResult extends DivisionInput {
  label: string;
  computed: number | null; // "Kapasitas dihitung"
  outputOk: number | null;
  outputSaturday: number | null;
  used: number; // "Dipakai di jadwal"
  source: "Formulir" | "Angka lama";
}

export interface Capacity {
  divisions: DivisionResult[];
  used: Record<DivisionKey, number>;
  workHours: number;
  colorChangeMinutes: number;
  yield: number;
  dryBasecoat: number;
  dryTopcoat: number;
  slowest: DivisionResult;
  finalPerDay: number;
}

export function computeCapacity(settings: ScheduleSettings, inputs: DivisionInput[], form: CapacityForm): Capacity {
  const workHours = form.useForm && form.effectiveHours ? form.effectiveHours : settings.workHoursPerDay;
  const colorChangeMinutes = form.useForm && form.changeoverMinutes != null ? form.changeoverMinutes : settings.colorChangeMinutes;

  const divisions = DIVISIONS.map(({ key, label }): DivisionResult => {
    const d = inputs.find((x) => x.key === key) ?? defaultDivision(key);
    let computed: number | null = d.knownCapacity;
    if (computed == null && d.workers != null && d.minutesPerUnit) {
      computed = Math.round((d.workers * Math.max(0, workHours * 60 - (d.lossMinutesPerDay ?? 0))) / d.minutesPerUnit);
    }
    const outputOk = computed == null ? null : Math.round(computed * (1 - (d.rejectPct ?? 0)));
    const fromForm = form.useForm && computed != null;
    return {
      ...d, label, computed, outputOk,
      outputSaturday: outputOk == null ? null : Math.round(outputOk * 0.5),
      used: fromForm ? computed! : d.legacyCapacity,
      source: fromForm ? "Formulir" : "Angka lama",
    };
  });

  const used = Object.fromEntries(divisions.map((d) => [d.key, d.used])) as Record<DivisionKey, number>;
  // Seperti sheet: dua varian Decal dirata-rata agar tidak dihitung dua kali.
  let yieldAll = settings.overallYield;
  if (form.useForm && divisions.every((d) => d.rejectPct != null)) {
    const ok = (k: DivisionKey) => 1 - divisions.find((d) => d.key === k)!.rejectPct!;
    yieldAll = ok("BUFFING") * ok("BASECOAT") * ((ok("DECAL_MOTIF") + ok("DECAL_SOLID")) / 2) * ok("TOPCOAT") * ok("QC1") * ok("ASSEMBLY") * ok("QC2");
  }
  const dry = (k: DivisionKey, fallback: number) => {
    const h = divisions.find((d) => d.key === k)!.waitHours;
    return form.useForm && h != null ? Math.ceil(h / 24) : fallback;
  };
  const slowest = divisions.reduce((a, b) => (b.used < a.used ? b : a));
  return {
    divisions, used, workHours, colorChangeMinutes, yield: yieldAll,
    dryBasecoat: dry("BASECOAT", settings.dryAfterBasecoat),
    dryTopcoat: dry("TOPCOAT", settings.dryAfterTopcoat),
    slowest, finalPerDay: Math.round(slowest.used * yieldAll),
  };
}

/** Kapasitas Decal campuran Motif/Solid sesuai komposisi target PO. */
export function effectiveDecal(totalTarget: number, motifTarget: number, capMotif: number, capSolid: number): number {
  const days = motifTarget / capMotif + (totalTarget - motifTarget) / capSolid;
  return days > 0 && Number.isFinite(days) ? totalTarget / days : capSolid;
}
