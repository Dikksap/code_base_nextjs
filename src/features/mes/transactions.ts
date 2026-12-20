import "server-only";

import { ID_PREFIX } from "@/domain/config";
import { MesEngine, type Result } from "@/domain/engine";
import { cloneSnap } from "@/domain/ledger";
import type { PenangananInput } from "@/domain/rs";
import type {
  MovInput,
  ProdInput,
  QcInput,
} from "@/domain/validate";
import type { ReasonInput } from "@/domain/types";
import { effectiveNow, nextId } from "@/domain/util";
import { db } from "@/lib/db";
import {
  loadSnapshot,
  persistAudit,
  persistDelta,
} from "./snapshot";
import {
  candidatePool,
  candidateShip,
  validatePoolEntry,
  validateShipment,
  type PoolInput,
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
      });
    } catch (e) {
      if (isUniqueViolation(e) && attempt < 2) continue;
      throw e;
    }
  }
  return fail(["Transaksi gagal tersimpan setelah percobaan ulang. Coba lagi."]);
}

export type ProductionFormInput = ProdInput & ReasonInput & { tanggal?: string };
export type MovementFormInput = MovInput & { tanggal?: string };
export type QcFormInput = QcInput & ReasonInput & { tanggal?: string };
export type PenangananFormInput = PenangananInput & { tanggal?: string };
export type CancelKind = "prod" | "mov" | "qc" | "ship" | "rsh";

export const submitProductionTx = (input: ProductionFormInput, actor: string) =>
  runEngineTx((eng) => eng.submitProduction(input), actor);

export const submitMovementTx = (input: MovementFormInput, actor: string) =>
  runEngineTx((eng) => eng.submitMovement(input), actor);

export const submitQcTx = (input: QcFormInput, actor: string) =>
  runEngineTx((eng) => eng.submitQC(input), actor);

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

/** Entri stok bersama: validasi saldo pool, lalu insert + audit. */
export async function submitPoolTx(
  input: PoolInput & { tanggal?: string },
  actor: string,
): Promise<Result> {
  const now = effectiveNow(new Date(), input.tanggal);
  if (!now) return fail([`Tanggal tidak valid: ${input.tanggal}. Pilih tanggal dari kalender.`]);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const S = await loadSnapshot(tx);
        const v = validatePoolEntry(input, S, { now });
        if (!v.ok) return fail(v.errors);
        const id = nextId(ID_PREFIX.pool, S.pool);
        const row = candidatePool(input, { now });
        row.id = id;
        await tx.sharedStock.create({
          data: {
            id: row.id, at: row.timestamp, stage: row.stage, key: row.key,
            baseCoat: row.baseCoat, qtyInput: row.qtyInput, qtyOk: row.qtyOk,
            qtyScrap: row.qtyScrap, operatorId: row.operatorId, note: row.note,
            status: row.status,
          },
        });
        await persistAudit(
          tx,
          [{
            at: row.timestamp, action: "POOL", record: id,
            reason: "Entri stok bersama",
            detail: `Tahap=${row.stage}; Key=${row.key}; Input=${row.qtyInput}; OK=${row.qtyOk}; Scrap=${row.qtyScrap}`,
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
  return fail(["Entri stok bersama gagal tersimpan setelah percobaan ulang. Coba lagi."]);
}
