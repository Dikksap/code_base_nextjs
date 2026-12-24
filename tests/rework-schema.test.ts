import { describe, expect, it } from "vitest";
import { cancelInputSchema, productionInputSchema, qcInputSchema, reworkStepInputSchema, stageInputSchema } from "@/features/mes/schema";

const qc = (reworkLines: object[], scrapLines: object[] = []) => ({
  stage: "QC 1", operatorId: "OP-005",
  items: [{ poId: "P", batchId: "B", productId: "X", refId: "R", qtyCheck: 2, reworkLines, scrapLines }],
});
const line = { reason: "a", handling: "b", qty: 1 };

describe("skema input rework", () => {
  it("mewajibkan divisi penyebab pada rework, bukan pada scrap", () => {
    expect(qcInputSchema.safeParse(qc([line])).success).toBe(false);
    expect(qcInputSchema.safeParse(qc([], [line])).success).toBe(true);
    const ok = qcInputSchema.parse(qc([{ ...line, causeProc: "P02", targetProc: "P01" }]));
    expect(ok.items[0]!.reworkLines[0]).toMatchObject({ causeProc: "P02", targetProc: "P01" });
  });

  it("mewajibkan penyebab pada input tahap dan produksi dengan rework", () => {
    const stage = { proc: "P04", operatorId: "OP-004", qty: 2, rework: 1, scrap: 0 };
    expect(stageInputSchema.safeParse(stage).success).toBe(false);
    expect(stageInputSchema.parse({ ...stage, reworkCause: "P02" }).reworkCause).toBe("P02");
    expect(stageInputSchema.safeParse({ ...stage, rework: 0 }).success).toBe(true);
    const prod = { poId: "P", batchId: "B", productId: "X", processId: "P04", operatorId: "OP-004", qtyInput: 1, qtyOk: 0, qtyRework: 1, qtyScrap: 0 };
    expect(productionInputSchema.safeParse(prod).success).toBe(false);
  });

  it("menerima langkah rework dan pembatalannya", () => {
    const step = { cardId: "RS-000001", proc: "P04", round: 1, operatorId: "OP-004", qtyOk: 1, qtyRework: 0, qtyScrap: 0, qtySendBack: 0 };
    expect(reworkStepInputSchema.safeParse(step).success).toBe(true);
    expect(cancelInputSchema.safeParse({ kind: "rwstep", recordId: "RWS-000001", reason: "x" }).success).toBe(true);
  });
});
