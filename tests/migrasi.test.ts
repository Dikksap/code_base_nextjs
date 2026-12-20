import { describe, expect, it } from "vitest";
import { applyPlan } from "../prisma/migrasi/apply";
import { buildPlan, wallMs, type Cell, type Workbook } from "../prisma/migrasi/plan";

const at = (ref: string) => {
  const m = /^([A-Z])(\d+)$/.exec(ref)!;
  return [Number(m[2]) - 1, m[1]!.charCodeAt(0) - 65] as const;
};
const form = (cells: Record<string, Cell>): Cell[][] => {
  const rows: Cell[][] = [];
  for (const [ref, v] of Object.entries(cells)) {
    const [r, c] = at(ref);
    (rows[r] ??= [])[c] = v;
  }
  return Array.from(rows, (r) => r ?? []);
};

const DIV = ["Buffing", "Basecoat", "Decal - varian Motif", "Decal - varian Solid", "Topcoat", "QC 1", "Assembly", "QC 2"];
const TABLES = ["PRODUCTION_ORDER", "TRANSAKSI_PRODUKSI", "TRANSAKSI_PERPINDAHAN", "TRANSAKSI_QC", "FINISHED_GOODS", "PENGIRIMAN", "LOG_REWORK_SCRAP", "RIWAYAT_PENANGANAN", "STOK_BERSAMA", "DOWNTIME"];

function workbook(daily: Cell[][] = [], holidays: Record<string, Cell> = { E5: "Jum, 25 Des 2026", E6: "Jum, 01 Jan 2027" }): Workbook {
  return {
    ...Object.fromEntries(TABLES.map((n) => [n, [["ID"]]])),
    PENGATURAN_JADWAL: form({ B5: 46357, B14: 1, B15: 1, B16: 30, B17: 8, B18: 0.9, B19: 2, B20: 2, ...holidays }),
    FORM_KAPASITAS: form({ C4: "Ya", C5: 8, ...Object.fromEntries(DIV.map((d, i) => [`A${11 + i}`, d])), G11: 196 }),
    DATA_HARIAN: [...Array.from({ length: 15 }, () => [] as Cell[]), ...daily],
    ANALISIS_SELISIH: [["D. CATATAN ALASAN"], ["Tanggal", "Tahap", "Alasan"], ["Sel, 15 Des 2026", "Decal", "Stiker telat"]],
  };
}

describe("impor", () => {
  it("membaca tanggal Indonesia dan angka serial", () => {
    expect(new Date(wallMs("Rab, 14 Okt 2026")!).toISOString()).toBe("2026-10-14T00:00:00.000Z");
    expect(new Date(wallMs(46357)!).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("memetakan pengaturan, hari libur, dan catatan", () => {
    const { data, errors } = buildPlan(workbook());
    expect(errors).toEqual([]);
    expect(data.setting.startDate.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(data.holidays.map((h) => h.date.toISOString().slice(0, 10))).toEqual(["2026-12-25", "2027-01-01"]);
    expect(data.divisions).toHaveLength(8);
    expect(data.notes).toEqual([{ date: new Date("2026-12-15T00:00:00Z"), stage: "Decal", reason: "Stiker telat" }]);
  });

  it("menolak hari libur ganda", () => {
    const { errors } = buildPlan(workbook([], { E5: "Jum, 25 Des 2026", E6: "Jum, 25 Des 2026" }));
    expect(errors.join()).toContain("libur ganda");
  });

  it("membaca DATA_HARIAN dan memperingatkan divisi tak dikenal", () => {
    const { data, warnings, errors } = buildPlan(workbook([
      ["Rab, 14 Okt 2026", "Buffing", "Hari penuh", 216, 215, 1, 0, "ok"],
      ["Rab, 14 Okt 2026", "Gudang", "Hari penuh", 1, 1],
    ]));
    expect(errors).toEqual([]);
    expect(data.daily).toMatchObject([{ division: "BUFFING", dayType: "HARI_PENUH", processed: 216, ok: 215 }]);
    expect(warnings.join()).toContain("Gudang");
  });

  it("membaca LOG_AUDIT", () => {
    const { data, errors } = buildPlan({
      ...workbook(),
      LOG_AUDIT: [["Log_ID", "Timestamp", "User", "Aksi", "Sheet", "Record_ID", "Alasan", "Detail"], ["LOG-000001", 46357.5, "a@b.c", "CANCEL", "X", "TRX-000001", "salah", "d"]],
    });
    expect(errors).toEqual([]);
    expect(data.audit).toMatchObject([{ actor: "a@b.c", action: "CANCEL", record: "TRX-000001", reason: "salah", detail: "d" }]);
  });

  it("dry-run tidak menyentuh database", async () => {
    const db = new Proxy({}, { get: () => { throw new Error("database disentuh"); } });
    await expect(applyPlan(db as never, buildPlan(workbook()).data, false)).resolves.toBe(false);
  });
});
