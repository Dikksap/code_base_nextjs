import { describe, expect, it } from "vitest";
import { computeCapacity, effectiveDecal } from "../src/domain/jadwal/kapasitas";
import { buildCalendar, cumAt } from "../src/domain/jadwal/kalender";
import { buildSchedule, type PoPlan } from "../src/domain/jadwal/jadwal";
import { dailyRows } from "../src/domain/jadwal/realisasi";
import { fmtDay } from "../src/domain/jadwal/tanggal";
import { DEFAULT_SETTINGS } from "../src/domain/jadwal/types";
import type { Snapshot } from "../src/domain/types";

const holidays = new Set(["2026-12-25", "2027-01-01"]);
const cap = computeCapacity(DEFAULT_SETTINGS, [], { useForm: true, effectiveHours: 8, changeoverMinutes: 30 });

/** PO-01..PO-08 pada kondisi sheet 20 Des 2026: varian, warna, target, FG. */
const PO: [string, "Motif" | "Solid", string, number, number][] = [
  ["PO-01", "Motif", "BOB", 1759, 194], ["PO-02", "Solid", "Black GLossy", 757, 0],
  ["PO-03", "Solid", "Black Doff", 504, 0], ["PO-04", "Motif", "Carbon", 360, 0],
  ["PO-05", "Motif", "Redline", 360, 0], ["PO-06", "Motif", "Nation", 360, 144],
  ["PO-07", "Solid", "White Glossy", 468, 0], ["PO-08", "Solid", "Platinum Grey", 432, 0],
];
const S: Snapshot = {
  products: PO.map(([id, variant, color]) => ({ id: `G-${id}`, name: "WINDBREAKER", variant, color, size: "LG", active: true })),
  processes: [], operators: [],
  pos: PO.map(([id, , , target]) => ({ id, batchId: "B", productId: `G-${id}`, target, status: "In Progress" })),
  fg: PO.filter((p) => p[4]).map(([id, , , , qtyFg]) => ({ id: `FG-${id}`, timestamp: new Date("2026-12-19T03:00:00Z"), status: "AKTIF", poId: id, batchId: "B", productId: `G-${id}`, qtyFg, refQcId: "", label: "", note: "" })),
  prod: [], mov: [], qc: [], ship: [], rs: [], rsh: [], pool: [], rws: [], checks: [],
};

describe("kalender", () => {
  const cal = buildCalendar("2026-12-01", holidays);
  it.each([["2026-12-01", 1], ["2026-12-05", 4.5], ["2026-12-12", 10], ["2026-12-20", 15.5], ["2026-12-26", 20]])("kumulatif %s = %d", (day, cum) => {
    expect(cumAt(cal, day)).toBe(cum);
  });
  it("format tanggal Indonesia", () => expect(fmtDay("2026-12-01")).toBe("Sel, 01 Des 2026"));
});

describe("kapasitas", () => {
  it("Decal efektif campuran", () => expect(effectiveDecal(5000, 2839, 80, 144)).toBeCloseTo(99.02, 2));
  it("divisi paling lambat dan output akhir", () => {
    expect(cap.slowest.label).toBe("Decal - varian Motif");
    expect(cap.finalPerDay).toBe(72);
  });
});

describe("target harian", () => {
  it("kumulatif s/d 20 Des sama dengan sheet", () => {
    const last = dailyRows(S, cap, "2026-12-01", holidays, "2026-12-20").at(-1)!;
    expect(last.cumTarget).toEqual({ Buffing: 3038, Basecoat: 2900, Decal: 1536, Topcoat: 2294, "QC 1": 2232, Assembly: 2232, "QC 2": 2232 });
  });
});

describe("jadwal produksi", () => {
  const plans: Record<string, PoPlan> = Object.fromEntries(PO.map(([id], i) => [id, { priority: i + 1, deadline: "2027-02-28" }]));
  const rows = buildSchedule(S, cap, DEFAULT_SETTINGS, holidays, plans);
  const expected: [string, number, number, string, number, number, string][] = [
    ["PO-01", 1565, 1739, "Decal 80", 0.0, 21.7, "2027-01-05"],
    ["PO-02", 757, 842, "Decal 144", 21.7, 27.6, "2027-01-12"],
    ["PO-03", 504, 560, "Decal 144", 27.6, 31.6, "2027-01-18"],
    ["PO-04", 360, 400, "Decal 80", 31.6, 36.7, "2027-01-23"],
    ["PO-05", 360, 400, "Decal 80", 36.7, 41.7, "2027-01-29"],
    ["PO-06", 216, 240, "Decal 80", 41.7, 44.8, "2027-02-03"],
    ["PO-07", 468, 520, "Decal 144", 44.8, 48.5, "2027-02-08"],
    ["PO-08", 432, 480, "Decal 144", 48.5, 51.9, "2027-02-11"],
  ];
  it("sesuai tabel angka uji", () => {
    expect(rows.map((r) => [r.poId, r.remaining, r.toProcess, `${r.bottleneck} ${r.bottleneckCap}`, Number(r.startAt.toFixed(1)), Number(r.endAt.toFixed(1)), r.endDate])).toEqual(expected);
    expect(rows.every((r) => r.status === "Aman")).toBe(true);
  });
});
