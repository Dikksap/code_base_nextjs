import { describe, expect, it, vi } from "vitest";
import { ledger } from "@/domain/ledger";
import { atQc1, base, op, PO, reason, rejectQc1 } from "./helpers/rework";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
const { movementQueue } = await import("@/features/mes/queries");

const reworkMoves = (eng: ReturnType<typeof atQc1>) => movementQueue(eng.S).filter((c) => c.type === "REWORK");

describe("tolakan membuat kartu", () => {
  it("menyimpan penyebab dan tujuan, tanpa perpindahan manual ke P10", () => {
    const eng = atQc1();
    const r = rejectQc1(eng, 3, "P02");
    expect(r.errors).toEqual([]);
    expect(eng.S.rs.at(-1)).toMatchObject({ kind: "Rework", causeProc: "P02", targetProc: "P02", qty: 3 });
    expect(reworkMoves(eng)).toEqual([]);
    expect(ledger(eng.S, PO).bal.P10).toBe(3);
    const move = eng.submitMovement({ ...base, fromProcess: "P05", toProcess: "P10", type: "REWORK", qty: 3, refId: r.id!, operatorId: op("P05") });
    expect(move.errors).toEqual(["Rework ini sudah punya kartu; kerjakan lewat antrean rework."]);
  });

  it("menolak divisi yang belum dilalui", () => {
    const eng = atQc1();
    expect(rejectQc1(eng, 3, "P06").errors).toEqual(["Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini."]);
    expect(eng.S.qc).toHaveLength(0);
  });

  it("menolak penyebab pada tahap yang tidak menolak untuk rework", () => {
    const eng = atQc1();
    const r = eng.submitProduction({
      ...base, processId: "P02", operatorId: op("P02"), qtyInput: 1, qtyOk: 0, qtyRework: 1, qtyScrap: 0,
      reworkLines: [{ ...reason, qty: 1, causeProc: "P01" }],
    });
    expect(r.errors).toEqual(["Rework hanya dicatat dari Topcoat, Assembly, QC 1, atau QC 2."]);
  });

  it("tanpa penyebab tetap memakai alur lama", () => {
    const eng = atQc1();
    const source = eng.S.prod.at(-1)!;
    eng.submitQC({ ...base, stage: "QC 1", refId: source.id, operatorId: op("P05"), qtyCheck: 10, qtyPass: 7, qtyRework: 3, qtyScrap: 0, reworkReason: "a", reworkHandling: "b" });
    expect(reworkMoves(eng)).toHaveLength(1);
  });

  it("membatalkan tolakan yang belum dikerjakan ikut membatalkan kartunya", () => {
    const eng = atQc1();
    const r = rejectQc1(eng);
    expect(eng.cancel("qc", r.id!, "salah").errors).toEqual([]);
    expect(ledger(eng.S, PO).bal.P10).toBe(0);
  });

  it("menolak pembatalan bila kartunya sudah dikerjakan", () => {
    const eng = atQc1();
    const r = rejectQc1(eng);
    const card = eng.S.rs.at(-1)!;
    eng.S.rws.push({
      id: "RWS-000001", timestamp: new Date("2026-12-02T01:00:00Z"), status: "AKTIF", cardId: card.id, proc: "P04", round: 1,
      operatorId: op("P04"), productId: "", qtyOk: 3, qtyRework: 0, qtyScrap: 0, qtySendBack: 0, targetProc: "", causeProc: "", reason: "", handling: "", note: "",
    });
    expect(eng.cancel("qc", r.id!, "salah").errors).toEqual([`Rework dari ${r.id} sudah dikerjakan. Batalkan langkah rework-nya dulu.`]);
  });
});
