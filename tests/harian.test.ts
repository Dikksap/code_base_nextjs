import { describe, expect, it } from "vitest";
import { autoDaily, mergeDaily } from "../src/domain/laporan/harian";
import type { Snapshot } from "../src/domain/types";

const at = new Date("2026-12-18T17:30:00Z"); // Sabtu 19 Des 00:30 WIB
const base = { timestamp: at, status: "AKTIF", note: "" };
const S = {
  products: [{ id: "S1", variant: "Solid" }],
  pool: [
    { ...base, stage: "Buffing", key: "", qtyInput: 10, qtyOk: 9 },
    { ...base, stage: "Decal", key: "Decal Solid Grey", qtyInput: 4, qtyOk: 4 },
    { ...base, stage: "Topcoat", key: "Decal Solid Grey", qtyInput: 4, qtyOk: 0 },
  ],
  prod: [
    { ...base, processId: "P01", productId: "S1", note: "Alokasi dari stok bersama (STK-1)", qtyInput: 4, qtyOk: 4 },
    { ...base, processId: "P04", productId: "S1", qtyInput: 4, qtyOk: 3 },
    { ...base, processId: "P06", productId: "S1", status: "VOID", qtyInput: 9, qtyOk: 9 },
  ],
  qc: [{ ...base, stage: "QC 1", qtyCheck: 3, qtyPass: 2 }],
  checks: [], rs: [], rws: [],
} as unknown as Snapshot;

describe("data harian otomatis", () => {
  const auto = autoDaily(S, new Set(["Decal Solid Grey"]), new Set());
  const get = (d: string) => auto.find((r) => r.division === d);

  it("menghitung per divisi tanpa menghitung alokasi dua kali", () => {
    expect(auto.map((r) => r.division).sort()).toEqual(["BUFFING", "DECAL_SOLID", "QC1", "TOPCOAT"]);
    expect(get("BUFFING")).toMatchObject({ day: "2026-12-19", dayType: "SABTU", processed: 10, ok: 9 });
    expect(get("QC1")).toMatchObject({ processed: 3, ok: 2 });
  });

  it("isian manual menggantikan hitungan otomatis", () => {
    const manual = { day: "2026-12-19", division: "BUFFING", dayType: "HARI_PENUH" as const, processed: 99, ok: 99, note: "", auto: false };
    const rows = mergeDaily([manual], auto);
    expect(rows.filter((r) => r.division === "BUFFING")).toEqual([manual]);
    expect(rows).toHaveLength(4);
  });
});
