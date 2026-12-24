import { describe, expect, it } from "vitest";
import { buildRsRows, rsCheck } from "../src/domain/rs";
import type { Snapshot } from "../src/domain/types";

const lines = [{ reason: "Bleber", handling: "Amplas", qty: 6 }, { reason: "Decal miring", handling: "Ganti", qty: 4 }];

describe("beberapa alasan rework dalam satu barang", () => {
  it("menolak bila jumlah per alasan tidak sama dengan total", () => {
    const errs: string[] = [];
    rsCheck({ reworkLines: lines }, 12, 0, errs);
    expect(errs).toEqual(["Jumlah per alasan rework (10) harus sama dengan total rework (12)."]);
  });

  it("menulis satu baris log per alasan", () => {
    const rows = buildRsRows({ products: [] } as unknown as Snapshot, { stage: "QC 1", refId: "QC-1", rework: 10, scrap: 0, reasons: { reworkLines: lines, scrapLines: [] } }, (n) => `RS-${n}`, new Date());
    expect(rows.map((r) => [r.kind, r.reason, r.qty])).toEqual([["Rework", "Bleber", 6], ["Rework", "Decal miring", 4]]);
  });
});
