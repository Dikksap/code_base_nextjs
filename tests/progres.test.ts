import { describe, expect, it } from "vitest";
import { computeCapacity } from "../src/domain/jadwal/kapasitas";
import { poProgress } from "../src/domain/jadwal/progres";
import { DEFAULT_SETTINGS } from "../src/domain/jadwal/types";
import type { Snapshot } from "../src/domain/types";

const settings = { ...DEFAULT_SETTINGS, startDate: "2026-12-21" };
const cap = computeCapacity(settings, [], { useForm: false, effectiveHours: null, changeoverMinutes: null });
const snap = (qtyFg: number, status = "Released") => ({
  products: [{ id: "A", name: "H", variant: "Solid", color: "X" }],
  pos: [{ id: "PO-01", productId: "A", target: 100, status }],
  fg: qtyFg ? [{ poId: "PO-01", qtyFg, status: "AKTIF", timestamp: new Date("2026-12-22T03:00:00Z") }] : [],
}) as unknown as Snapshot;
const run = (qtyFg: number, today: string, status?: string) => poProgress(snap(qtyFg, status), cap, settings, new Set(), {}, today)[0]!;

describe("jadwal vs realisasi per PO", () => {
  it("tanggal rencana tidak bergeser saat barang jadi bertambah", () => {
    expect(run(60, "2026-12-21").end).toBe(run(0, "2026-12-21").end);
    expect(run(60, "2026-12-21")).toMatchObject({ done: 60, target: 100, status: "Dalam jadwal" });
    expect(run(60, "2026-12-20").status).toBe("Dalam jadwal");
  });

  it("menentukan status", () => {
    expect(run(0, "2026-12-20").status).toBe("Belum waktunya");
    expect(run(10, "2027-06-01").status).toBe("Lewat jadwal");
    expect(run(100, "2027-06-01", "Completed")).toMatchObject({ status: "Selesai", finishedOn: "2026-12-22" });
  });
});
