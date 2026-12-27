import "server-only";

import type { CheckInput } from "@/domain/check";
import { ID_PREFIX } from "@/domain/config";
import { MesEngine, type Result, type ReworkStepInput } from "@/domain/engine";
import { cloneSnap } from "@/domain/ledger";
import type { PenangananInput } from "@/domain/rs";
import type {
  MovInput,
  ProdInput,
  QcInput,
} from "@/domain/validate";
import type { ReasonInput } from "@/domain/types";
import type { ReasonLine } from "@/domain/types";
import { colorMap, runStage, type StageInput } from "@/domain/stage";
import { nextId } from "@/domain/util";
import { db } from "@/lib/db";
import { scheduleRank } from "./rank";
import {
  loadSnapshot,
  persistAudit,
  persistDelta,
} from "./snapshot";
import {
  candidateShip,
  validateShipment,
  type ShipInput,
} from "./validate-extras";

export type { Result } from "@/domain/engine";

const fail = (errors: string[]): Result => ({
  ok: false,
  errors,
  message: `DITOLAK:\n- ${errors.join("\n- ")}`,
});

const isUniqueViolation = (e: unknown): boolean =>
  e instanceof Error && "code" in e && (e as { code?: string }).code === "P2002";

/**
 * Jalankan satu operasi MesEngine di dalam `prisma.$transaction`:
 * muat snapshot -> engine memvalidasi & memutasi -> tulis delta + audit.
 * Tabrakan ID (P2002) akibat dua submit bersamaan diulang maks 3x dengan
 * snapshot baru. Hasil `ok:false` tidak menulis apa pun.
 */
async function runEngineTx(
  work: (eng: MesEngine) => Result,
  actor: string,
): Promise<Result> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const S = await loadSnapshot(tx);
        const before = cloneSnap(S);
        const eng = new MesEngine(S);
        const result = work(eng);
        if (result.ok) {
          await persistDelta(tx, before, S);
          await persistAudit(tx, eng.audit, actor);
        }
        return result;
      }, { timeout: 30_000 });
    } catch (e) {
      if (isUniqueViolation(e) && attempt < 2) continue;
      throw e;
    }
  }
  return fail(["Transaksi gagal tersimpan setelah percobaan ulang. Coba lagi."]);
}

export type ProductionFormInput = ProdInput & ReasonInput & { tanggal?: string };
export type MovementFormInput = MovInput & { tanggal?: string };
export interface QcFormInput {
  stage: "QC 1" | "QC 2";
  operatorId: string;
  note?: string;
  tanggal?: string;
  items: (Pick<QcInput, "poId" | "batchId" | "productId" | "refId"> & { qtyCheck: number; reworkLines: ReasonLine[]; scrapLines: ReasonLine[] })[];
}
export type PenangananFormInput = PenangananInput & { tanggal?: string };
export type CancelKind = "prod" | "mov" | "qc" | "ship" | "rsh" | "rwstep" | "check";

export const submitProductionTx = (input: ProductionFormInput, actor: string) =>
  runEngineTx((eng) => eng.submitProduction(input), actor);

export const submitMovementTx = (input: MovementFormInput, actor: string) =>
  runEngineTx((eng) => eng.submitMovement(input), actor);

/** Satu sesi QC bisa berisi beberapa barang; semuanya tersimpan atau tidak sama sekali. */
export const submitQcTx = ({ items, ...session }: QcFormInput, actor: string) =>
  runEngineTx((eng) => {
    const ids: string[] = [];
    for (const item of items) {
      const total = (lines: ReasonLine[]) => lines.reduce((t, l) => t + l.qty, 0);
      const qtyRework = total(item.reworkLines), qtyScrap = total(item.scrapLines);
      const result = eng.submitQC({ ...session, ...item, qtyRework, qtyScrap, qtyPass: item.qtyCheck - qtyRework - qtyScrap });
      if (!result.ok) {
        const errors = result.errors.map((e) => `${item.poId} (${item.refId}): ${e}`);
        return { ok: false, errors, message: errors.join("\n") };
      }
      ids.push(result.fgId ? `${result.id} + ${result.fgId}` : result.id!);
    }
    return { ok: true, id: ids[0], errors: [], message: `QC tersimpan untuk ${items.length} barang: ${ids.join(", ")}` };
  }, actor);

export const submitReworkStepTx = (input: ReworkStepInput, actor: string) =>
  runEngineTx((eng) => eng.submitReworkStep(input), actor);

export const submitCheckTx = (input: CheckInput, actor: string) =>
  runEngineTx((eng) => {
    const result = eng.submitCheck(input);
    if (result.ok) eng.audit.push({ at: new Date(), action: "POOL", record: result.id!, reason: `Periksa terima ${input.stage}`, detail: `Lolos=${input.qtyPass}; Rework=${input.qtyRework}; Scrap=${input.qtyScrap}; Operator=${input.operatorId}` });
    return result;
  }, actor);

export const submitPenangananTx = (input: PenangananFormInput, actor: string) =>
  runEngineTx((eng) => eng.submitPenanganan(input), actor);

export const cancelTx = (kind: CancelKind, recordId: string, reason: string, actor: string) =>
  runEngineTx((eng) => eng.cancel(kind, recordId, reason), actor);

/** Pengiriman FG: validasi ekstra di atas ledger, lalu insert + audit. */
export async function submitShipmentTx(input: ShipInput, actor: string): Promise<Result> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const S = await loadSnapshot(tx);
        const v = validateShipment(input, S, { now: new Date() });
        if (!v.ok || !v.fg) return fail(v.errors);
        const fg = v.fg;
        const id = nextId(ID_PREFIX.ship, S.ship);
        const row = candidateShip(input, fg, { now: new Date() });
        row.id = id;
        await tx.shipment.create({
          data: {
            id: row.id, at: row.timestamp, fgId: row.fgId, poId: row.poId,
            productId: row.productId, qty: row.qty, destination: row.destination,
            docRef: row.docRef, note: row.note, status: row.status,
          },
        });
        await persistAudit(
          tx,
          [{
            at: row.timestamp, action: "SHIPMENT", record: id,
            reason: "Pengiriman Finished Goods",
            detail: `FG=${row.fgId}; Qty=${row.qty}; Tujuan=${row.destination}`,
          }],
          actor,
        );
        return { ok: true, id, errors: [], message: `Tersimpan: ${id}` };
      });
    } catch (e) {
      if (isUniqueViolation(e) && attempt < 2) continue;
      throw e;
    }
  }
  return fail(["Pengiriman gagal tersimpan setelah percobaan ulang. Coba lagi."]);
}

/** Input satu tahap: stok bersama, produksi, perpindahan, dan log ditulis dalam satu transaksi. */
export async function submitStageTx(input: StageInput, actor: string): Promise<Result> {
  const [colors, rank] = await Promise.all([db.color.findMany(), scheduleRank()]);
  const W = colorMap(colors);
  return runEngineTx((eng) => {
    const result = runStage(eng, W, input, rank);
    const poolIds = eng.S.pool.map((r) => r.id);
    if (result.ok && result.id && poolIds.includes(result.id)) {
      eng.audit.push({
        at: new Date(), action: "POOL", record: result.id, reason: `Input tahap ${input.proc}`,
        detail: `Input=${input.qty}; Operator=${input.operatorId}`,
      });
    }
    return result;
  }, actor);
}
