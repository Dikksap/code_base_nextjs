import { describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../src/domain/types";

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/db", () => ({ db: {} }));
const { qcCandidates } = await import("../src/features/mes/queries");

const base = { timestamp: new Date("2026-12-20T03:00:00Z"), status: "AKTIF", note: "", poId: "PO-01", productId: "A" };
const snap = (moved: number) => ({
  products: [], processes: [], pos: [{ id: "PO-01", productId: "A", target: 100, status: "In Progress" }],
  prod: [{ ...base, id: "TRX-1", processId: "P04", qtyInput: 72, qtyOk: 72, qtyRework: 0, qtyScrap: 0 }],
  mov: moved ? [{ ...base, id: "MOV-1", type: "NORMAL", fromProcess: "P04", toProcess: "P05", refId: "TRX-1", qty: moved }] : [],
  qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [], checks: [], operators: [],
}) as unknown as Snapshot;

describe("antrean QC 1", () => {
  it("hasil Topcoat baru bisa di-QC setelah dipindahkan ke QC 1", () => {
    expect(qcCandidates(snap(0), "PO-01", "QC 1")).toEqual([]);
    expect(qcCandidates(snap(50), "PO-01", "QC 1")).toMatchObject([{ refId: "TRX-1", remaining: 50 }]);
  });
});
