import { describe, expect, it } from "vitest";
import {
  validatePoolEntry,
  validateShipment,
} from "../src/features/mes/validate-extras";
import type { Snapshot } from "../src/domain/types";

/** Snapshot minimal buatan tangan untuk validasi ekstra (pengiriman & pool). */
function baseSnapshot(): Snapshot {
  return {
    products: [
      { id: "PRD-001", name: "Helm RSV", variant: "STD", color: "Hitam", size: "M", active: true },
    ],
    processes: [
      { id: "P01", name: "Buffing", kind: "Produksi", active: true },
      { id: "P04", name: "Topcoat", kind: "Produksi", active: true },
      { id: "P06", name: "Assembly", kind: "Produksi", active: true },
      { id: "P07", name: "QC 2", kind: "QC", active: true },
    ],
    operators: [
      { id: "OP-001", name: "Andi", processId: "P01", active: true },
      { id: "OP-002", name: "Budi", processId: "P07", active: true },
      { id: "OP-003", name: "Nonaktif", processId: "P01", active: false },
    ],
    pos: [
      { id: "PO-2612-001", batchId: "B1", productId: "PRD-001", target: 10, status: "In Progress" },
    ],
    prod: [
      {
        id: "TRX-000001", timestamp: new Date("2026-12-01T08:00:00Z"),
        poId: "PO-2612-001", batchId: "B1", productId: "PRD-001", processId: "P01",
        operatorId: "OP-001", qtyInput: 10, qtyOk: 10, qtyRework: 0, qtyScrap: 0,
        note: "", status: "AKTIF",
      },
      {
        id: "TRX-000002", timestamp: new Date("2026-12-01T09:00:00Z"),
        poId: "PO-2612-001", batchId: "B1", productId: "PRD-001", processId: "P06",
        operatorId: "OP-002", qtyInput: 8, qtyOk: 8, qtyRework: 0, qtyScrap: 0,
        note: "", status: "AKTIF",
      },
    ],
    mov: [],
    qc: [
      {
        id: "QC-000001", timestamp: new Date("2026-12-01T10:00:00Z"),
        poId: "PO-2612-001", batchId: "B1", productId: "PRD-001", stage: "QC 2",
        refId: "TRX-000002", qtyCheck: 8, qtyPass: 8, qtyRework: 0, qtyScrap: 0,
        operatorId: "OP-002", note: "", status: "AKTIF",
      },
    ],
    fg: [
      {
        id: "FG-000001", timestamp: new Date("2026-12-01T10:00:00Z"),
        poId: "PO-2612-001", batchId: "B1", productId: "PRD-001", qtyFg: 8,
        refQcId: "QC-000001", label: "Helm RSV - STD - Hitam - M",
        note: "Otomatis dari QC 2 Pass", status: "AKTIF",
      },
    ],
    ship: [],
    rs: [],
    rsh: [], rws: [], checks: [],
    pool: [],
  };
}

const ctx = { now: new Date("2026-12-01T12:00:00Z") };
const shipBase = { fgId: "FG-000001", qty: 8, destination: "Toko A", docRef: "SJ-1", note: "", operatorId: "OP-001" };
const poolOp = { operatorId: "OP-001", note: "" };

describe("validateShipment", () => {
  it("pengiriman penuh valid dan menemukan lot FG", () => {
    const r = validateShipment(shipBase, baseSnapshot(), ctx);
    expect(r.ok).toBe(true);
    expect(r.fg?.id).toBe("FG-000001");
  });

  it("melebihi sisa lot ditolak lewat ledger", () => {
    const r = validateShipment({ ...shipBase, qty: 9 }, baseSnapshot(), ctx);
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/Qty_FG|melebihi/);
  });

  it("lot FG yang sudah dibatalkan ditolak", () => {
    const S = baseSnapshot();
    S.fg[0]!.status = "VOID";
    const r = validateShipment(shipBase, S, ctx);
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/tidak ditemukan atau sudah dibatalkan/);
  });

  it("pengiriman yang sama dalam 10 menit dianggap duplikat", () => {
    const S = baseSnapshot();
    S.ship.push({
      id: "SHP-000001", timestamp: new Date("2026-12-01T11:58:00Z"),
      fgId: "FG-000001", poId: "PO-2612-001", productId: "PRD-001",
      qty: 8, destination: "Toko A", docRef: "SJ-1", note: "", status: "AKTIF",
    });
    const r = validateShipment(shipBase, S, ctx);
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/duplikat/);
  });

  it("operator tidak dikenal / tidak aktif ditolak", () => {
    expect(validateShipment({ ...shipBase, operatorId: "OP-XXX" }, baseSnapshot(), ctx).ok).toBe(false);
    expect(validateShipment({ ...shipBase, operatorId: "OP-003" }, baseSnapshot(), ctx).ok).toBe(false);
  });
});

describe("validatePoolEntry", () => {
  it("Buffing menghasilkan stok; Basecoat mengonsumsi buf", () => {
    const S = baseSnapshot();
    S.pool.push({
      id: "STK-000001", timestamp: ctx.now, stage: "Buffing", key: "", baseCoat: "",
      qtyInput: 10, qtyOk: 10, qtyScrap: 0, operatorId: "OP-001", note: "", status: "AKTIF",
    });
    expect(validatePoolEntry(
      { stage: "Basecoat", key: "Hitam", baseCoat: "Hitam", qtyInput: 10, qtyOk: 10, qtyScrap: 0, ...poolOp },
      S, ctx,
    ).ok).toBe(true);
    // Melebihi buf yang tersedia (10) ditolak.
    const over = validatePoolEntry(
      { stage: "Basecoat", key: "Hitam", baseCoat: "Hitam", qtyInput: 11, qtyOk: 11, qtyScrap: 0, ...poolOp },
      S, ctx,
    );
    expect(over.ok).toBe(false);
    expect(over.errors.join(" ")).toMatch(/stok Buffing/);
  });

  it("Decal wajib cat dasar yang tersedia", () => {
    const S = baseSnapshot();
    S.pool.push(
      {
        id: "STK-000001", timestamp: ctx.now, stage: "Buffing", key: "", baseCoat: "",
        qtyInput: 10, qtyOk: 10, qtyScrap: 0, operatorId: "OP-001", note: "", status: "AKTIF",
      },
      {
        id: "STK-000002", timestamp: ctx.now, stage: "Basecoat", key: "Hitam", baseCoat: "Hitam",
        qtyInput: 10, qtyOk: 9, qtyScrap: 1, operatorId: "OP-001", note: "", status: "AKTIF",
      },
    );
    expect(validatePoolEntry(
      { stage: "Decal", key: "StripX", baseCoat: "Hitam", qtyInput: 9, qtyOk: 9, qtyScrap: 0, ...poolOp },
      S, ctx,
    ).ok).toBe(true);
    const wrong = validatePoolEntry(
      { stage: "Decal", key: "StripX", baseCoat: "Putih", qtyInput: 1, qtyOk: 1, qtyScrap: 0, ...poolOp },
      S, ctx,
    );
    expect(wrong.ok).toBe(false);
    expect(wrong.errors.join(" ")).toMatch(/stok cat "Putih"/);
  });

  it("Qty_Input harus sama dengan OK+Scrap", () => {
    const r = validatePoolEntry(
      { stage: "Buffing", key: "", baseCoat: "", qtyInput: 10, qtyOk: 8, qtyScrap: 1, ...poolOp },
      baseSnapshot(), ctx,
    );
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/OK\+Scrap/);
  });
});
