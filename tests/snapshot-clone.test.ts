import { describe, expect, it } from "vitest";
import { cloneSnap } from "../src/domain/ledger";
import type { Snapshot } from "../src/domain/types";

describe("cloneSnap", () => {
  it("menyalin PO, sehingga perubahan status terlihat saat dibandingkan", () => {
    // persistDelta membandingkan salinan "sebelum" dengan snapshot yang
    // dimutasi engine; baris PO yang dipakai bersama membuat status hilang.
    const asli: Snapshot = {
      products: [], processes: [], operators: [],
      pos: [{ id: "PO-2612-001", batchId: "B1", productId: "PRD-001", target: 10, status: "Released" }],
      prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [],
      checks: [{ id: "PRK-000001", timestamp: new Date(), status: "AKTIF", stage: "Buffing", key: "", baseCoat: "", qtyPass: 1, qtyRework: 0, qtyScrap: 0, operatorId: "OP-002", note: "" }],
    };
    const sebelum = cloneSnap(asli);
    asli.pos[0]!.status = "In Progress";
    expect(sebelum.pos[0]!.status).toBe("Released");
  });

  it("menyalin pemeriksaan stok bersama", () => {
    const asli = { products: [], processes: [], operators: [], pos: [], prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [],
      checks: [{ id: "PRK-000001", timestamp: new Date(), status: "AKTIF", stage: "Buffing", key: "", baseCoat: "", qtyPass: 1, qtyRework: 0, qtyScrap: 0, operatorId: "OP-002", note: "" }] } as Snapshot;
    const salinan = cloneSnap(asli);
    salinan.checks[0]!.status = "VOID";
    expect(asli.checks[0]!.status).toBe("AKTIF");
  });
});
