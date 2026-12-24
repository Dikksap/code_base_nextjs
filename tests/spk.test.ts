import { describe, expect, it } from "vitest";
import type { DayRow } from "@/domain/jadwal/realisasi";
import { zeroStages } from "@/domain/jadwal/realisasi";
import { dayTarget, formatSpkNumber, operatorsFor } from "@/domain/spk";
import { RESET_TABLES } from "@/features/mes/reset";
import { spkSchema, templateSchema } from "@/features/spk/schema";

describe("nomor SPK", () => {
  it("mengisi divisi, tahun, bulan, dan urutan tiga angka", () => {
    expect(formatSpkNumber("SPK/{DIV}/{YYYY}/{MM}/{NNN}", "Buffing", "2026-12-23", 1)).toBe("SPK/BUF/2026/12/001");
    expect(formatSpkNumber("{NNN}-{DIV}-{MM}-{YYYY}", "QC 2", "2027-01-05", 42)).toBe("042-QC2-01-2027");
  });
});

describe("target harian per divisi", () => {
  const rows = [{ day: "2026-12-23", target: { ...zeroStages(), Decal: 80 } }] as DayRow[];
  it("mengambil target tahap pada tanggal itu", () => {
    expect(dayTarget(rows, "2026-12-23", "Decal")).toBe(80);
  });
  it("0 bila tanggal di luar jadwal", () => {
    expect(dayTarget(rows, "2026-11-01", "Decal")).toBe(0);
  });
});

describe("operator per divisi", () => {
  const ops = [
    { id: "OP-002", name: "Budi", processId: "P01", active: true },
    { id: "OP-001", name: "Andi", processId: "P01", active: true },
    { id: "OP-003", name: "Cici", processId: "P02", active: true },
    { id: "OP-004", name: "Dedi", processId: "P01", active: false },
  ];
  it("hanya operator aktif divisi itu, urut nama", () => {
    expect(operatorsFor(ops, "Buffing").map((o) => o.name)).toEqual(["Andi", "Budi"]);
  });
});

describe("validasi", () => {
  const template = {
    name: "Harian", title: "SURAT PERINTAH KERJA", numberFormat: "SPK/{DIV}/{YYYY}/{MM}/{NNN}",
    opening: "", instructions: "", signers: "Kepala Produksi\n\n Operator ",
  };
  it("memecah penanda tangan per baris", () => {
    expect(templateSchema.parse(template).signers).toEqual(["Kepala Produksi", "Operator"]);
  });
  it("menolak format nomor yang bisa menghasilkan nomor kembar", () => {
    expect(templateSchema.safeParse({ ...template, numberFormat: "SPK/{NNN}" }).success).toBe(false);
  });
  const spk = { templateId: "1", date: "2026-12-23", stage: "Buffing", target: "120", operators: ["Andi"], note: "" };
  it("menerima SPK lengkap", () => {
    expect(spkSchema.parse(spk).target).toBe(120);
  });
  it.each([
    ["tanpa operator", { operators: [] }],
    ["target nol", { target: "0" }],
    ["target pecahan", { target: "1.5" }],
    ["divisi asing", { stage: "Gudang" }],
    ["tanggal tidak ada", { date: "2026-02-30" }],
  ])("menolak %s", (_, patch) => {
    expect(spkSchema.safeParse({ ...spk, ...patch }).success).toBe(false);
  });
});

describe("reset data", () => {
  const tables: string[] = RESET_TABLES.map(([t]) => t);
  it("menghapus SPK terbit, template dipertahankan", () => {
    expect(tables).toContain("spk");
    expect(tables).not.toContain("spkTemplate");
  });
});
