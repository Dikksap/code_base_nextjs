import { describe, expect, it, vi } from "vitest";
import { atQc1, op, reason, base, PO } from "./helpers/rework";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
const { reworkQueue } = await import("@/features/mes/queries");

describe("antrean rework", () => {
  it("menampilkan kartu per divisi, terlama dulu, dengan umur", () => {
    const eng = atQc1();
    const source = eng.S.prod.at(-1)!.id;
    const reject = (qty: number, tanggal: string) =>
      eng.submitQC({
        ...base, stage: "QC 1", refId: source, operatorId: op("P05"), qtyCheck: qty, qtyPass: 0, qtyRework: qty, qtyScrap: 0, tanggal,
        reworkLines: [{ ...reason, qty, causeProc: "P04" }],
      });
    expect(reject(2, "2026-12-03").errors).toEqual([]);
    expect(reject(3, "2026-12-02").errors).toEqual([]);
    const [newer, older] = eng.S.rs.map((r) => r.id);
    const q = reworkQueue(eng.S, "P04", new Date("2026-12-04T05:00:00Z"));
    expect(q.map((x) => x.cardId)).toEqual([older, newer]);
    expect(q[0]).toMatchObject({ qty: 3, rejectStage: "QC 1", causeProc: "P04", ageDays: 2, round: 1, poId: PO, sizes: [] });
    expect(q[0]!.origin).toBe(`${PO} · Helm - Solid - Black Doff`);
    expect(reworkQueue(eng.S, "P05", new Date())).toEqual([]);
  });

  it("memberi pilihan ukuran di Assembly", () => {
    const eng = atQc1();
    eng.S.rs.push({
      id: "RS-000009", timestamp: new Date("2026-12-02T01:00:00Z"), status: "AKTIF", kind: "Rework", stage: "QC 2", poId: PO, batchId: "B1",
      productId: "PRD-002", productLabel: "", refId: "x", qty: 1, reason: "a", handling: "b", note: "", operatorId: op("P07"), causeProc: "P06", targetProc: "P06",
    });
    expect(reworkQueue(eng.S, "P06", new Date("2026-12-01T01:00:00Z"))[0]).toMatchObject({ sizes: ["XL"], ageDays: 0 });
  });
});
