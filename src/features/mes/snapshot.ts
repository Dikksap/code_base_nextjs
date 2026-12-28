import "server-only";

import type { AuditEntry } from "@/domain/engine";
import type {
  FgRow,
  MovRow,
  PoolCheckRow,
  PoolRow,
  PoStatus,
  ProdRow,
  Product,
  ProductionOrder,
  QcRow,
  QcStage,
  ReworkStepRow,
  RsRow,
  RshRow,
  ShipRow,
  Snapshot,
  Status,
} from "@/domain/types";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * Jembatan snapshot domain <-> Prisma.
 *
 * Seluruh transaksi MES berjalan di dalam satu `prisma.$transaction`:
 * snapshot dimuat dari DB, `MesEngine` memvalidasi & memutasi salinan di
 * memori, lalu `persistDelta` menulis hanya baris baru dan perubahan status.
 * Urutan tulis mengikuti dependensi FK: `production_entry`/`qc_entry` ->
 * `finished_good` -> `rework_scrap_log` -> `handling_history` -> `movement`
 * -> `shipment` -> `shared_stock`.
 */

export type MesClient = PrismaClient | Prisma.TransactionClient;

/* ---------- Pemetaan enum ---------- */

const PO_TO_DOMAIN: Record<string, PoStatus> = {
  Draft: "Draft",
  Released: "Released",
  InProgress: "In Progress",
  Completed: "Completed",
  Cancelled: "Cancelled",
};
const PO_TO_PRISMA: Record<PoStatus, "Draft" | "Released" | "InProgress" | "Completed" | "Cancelled"> = {
  Draft: "Draft",
  Released: "Released",
  "In Progress": "InProgress",
  Completed: "Completed",
  Cancelled: "Cancelled",
};

const QC_TO_DOMAIN: Record<string, QcStage> = { QC1: "QC 1", QC2: "QC 2" };
const QC_TO_PRISMA: Record<QcStage, "QC1" | "QC2"> = { "QC 1": "QC1", "QC 2": "QC2" };

export const toDomainPoStatus = (s: string): PoStatus => PO_TO_DOMAIN[s] ?? "Draft";
export const toPrismaPoStatus = (s: PoStatus) => PO_TO_PRISMA[s];
export const toDomainQcStage = (s: string): QcStage => QC_TO_DOMAIN[s] ?? "QC 1";
export const toPrismaQcStage = (s: QcStage) => QC_TO_PRISMA[s];

/* ---------- Muat snapshot ---------- */

export async function loadSnapshot(db: MesClient): Promise<Snapshot> {
  const [products, processes, operators, pos, prod, mov, qc, fg, ship, rs, rsh, pool, rws, checks] =
    await Promise.all([
      db.product.findMany(),
      db.process.findMany(),
      db.operator.findMany(),
      db.productionOrder.findMany({ orderBy: { createdAt: "asc" } }),
      db.productionEntry.findMany({ orderBy: { at: "asc" } }),
      db.movement.findMany({ orderBy: { at: "asc" } }),
      db.qcEntry.findMany({ orderBy: { at: "asc" } }),
      db.finishedGood.findMany({ orderBy: { at: "asc" } }),
      db.shipment.findMany({ orderBy: { at: "asc" } }),
      db.reworkScrapLog.findMany({ orderBy: { at: "asc" } }),
      db.handlingHistory.findMany({ orderBy: { at: "asc" } }),
      db.sharedStock.findMany({ orderBy: { at: "asc" } }),
      db.reworkStep.findMany({ orderBy: [{ at: "asc" }, { id: "asc" }] }),
      db.poolCheck.findMany({ orderBy: [{ at: "asc" }, { id: "asc" }] }),
    ]);

  return {
    products: products.map(
      (r): Product => ({ id: r.id, name: r.name, variant: r.variant, color: r.color, size: r.size, active: r.active }),
    ),
    processes: processes.map((r) => ({ id: r.id, name: r.name, kind: r.kind, active: r.active })),
    operators: operators.map((r) => ({ id: r.id, name: r.name, processId: r.processId, active: r.active })),
    pos: pos.map(
      (r): ProductionOrder => ({
        id: r.id,
        batchId: r.batchId,
        productId: r.productId,
        target: r.target,
        status: toDomainPoStatus(r.status),
      }),
    ),
    prod: prod.map(
      (r): ProdRow => ({
        id: r.id, timestamp: r.at, poId: r.poId, batchId: r.batchId, productId: r.productId,
        processId: r.processId, operatorId: r.operatorId, qtyInput: r.qtyInput, qtyOk: r.qtyOk,
        qtyRework: r.qtyRework, qtyScrap: r.qtyScrap, note: r.note, status: r.status as Status,
        cardStepId: r.cardStepId,
      }),
    ),
    mov: mov.map(
      (r): MovRow => ({
        id: r.id, timestamp: r.at, poId: r.poId, batchId: r.batchId, productId: r.productId,
        fromProcess: r.fromProcess, toProcess: r.toProcess, type: r.type,
        qty: r.qty, refId: r.refId, operatorId: r.operatorId, note: r.note, status: r.status as Status,
      }),
    ),
    qc: qc.map(
      (r): QcRow => ({
        id: r.id, timestamp: r.at, poId: r.poId, batchId: r.batchId, productId: r.productId,
        stage: toDomainQcStage(r.stage), refId: r.refId, qtyCheck: r.qtyCheck, qtyPass: r.qtyPass,
        qtyRework: r.qtyRework, qtyScrap: r.qtyScrap, operatorId: r.operatorId, note: r.note,
        status: r.status as Status, cardStepId: r.cardStepId,
      }),
    ),
    fg: fg.map(
      (r): FgRow => ({
        id: r.id, timestamp: r.at, poId: r.poId, batchId: r.batchId, productId: r.productId,
        qtyFg: r.qtyFg, refQcId: r.refQcId, label: r.label, note: r.note, status: r.status as Status,
      }),
    ),
    ship: ship.map(
      (r): ShipRow => ({
        id: r.id, timestamp: r.at, fgId: r.fgId, poId: r.poId, productId: r.productId,
        qty: r.qty, destination: r.destination, docRef: r.docRef, note: r.note,
        status: r.status as Status,
      }),
    ),
    rs: rs.map(
      (r): RsRow => ({
        id: r.id, timestamp: r.at, kind: r.kind, stage: r.stage, poId: r.poId, batchId: r.batchId,
        productId: r.productId, productLabel: r.label, refId: r.refId, qty: r.qty, reason: r.reason,
        handling: r.handling, note: r.note, operatorId: r.operatorId, status: r.status as Status,
        causeProc: r.causeProc, targetProc: r.targetProc,
      }),
    ),
    rsh: rsh.map(
      (r): RshRow => ({
        id: r.id, timestamp: r.at, rsId: r.rsId, qtyDone: r.qtyDone, result: r.result, note: r.note,
        operatorId: r.operatorId, refMovementId: r.refMovementId, status: r.status as Status,
      }),
    ),
    rws: rws.map(
      (r): ReworkStepRow => ({
        id: r.id, timestamp: r.at, cardId: r.cardId, proc: r.proc, round: r.round, operatorId: r.operatorId,
        productId: r.productId, qtyOk: r.qtyOk, qtyRework: r.qtyRework, qtyScrap: r.qtyScrap,
        qtySendBack: r.qtySendBack, targetProc: r.targetProc, causeProc: r.causeProc, reason: r.reason,
        handling: r.handling, note: r.note, status: r.status as Status,
      }),
    ),
    pool: pool.map(
      (r): PoolRow => ({
        id: r.id, timestamp: r.at, stage: r.stage as PoolRow["stage"], key: r.key, baseCoat: r.baseCoat,
        qtyInput: r.qtyInput, qtyOk: r.qtyOk, qtyScrap: r.qtyScrap, operatorId: r.operatorId,
        note: r.note, status: r.status as Status, needsCheck: r.needsCheck,
      }),
    ),
    checks: checks.map(
      (r): PoolCheckRow => ({
        id: r.id, timestamp: r.at, stage: r.stage as PoolCheckRow["stage"], key: r.key, baseCoat: r.baseCoat,
        qtyPass: r.qtyPass, qtyRework: r.qtyRework, qtyScrap: r.qtyScrap, operatorId: r.operatorId,
        note: r.note, status: r.status as Status,
      }),
    ),
  };
}

/* ---------- Selisih status & baris baru ---------- */

const newRows = <T extends { id: string }>(before: T[], after: T[]): T[] => {
  const ids = new Set(before.map((r) => r.id));
  return after.filter((r) => !ids.has(r.id));
};

interface StatusDelegate {
  update: (args: { where: { id: string }; data: { status: Status } }) => Promise<unknown>;
}

async function persistStatusChanges<T extends { id: string; status: Status }>(
  delegate: StatusDelegate,
  before: T[],
  after: T[],
): Promise<void> {
  const beforeById = new Map(before.map((r) => [r.id, r]));
  for (const row of after) {
    const prev = beforeById.get(row.id);
    if (prev && prev.status !== row.status) {
      await delegate.update({ where: { id: row.id }, data: { status: row.status } });
    }
  }
}

/** Tulis baris baru + perubahan status dari mutasi MesEngine ke DB (dalam tx). */
export async function persistDelta(
  tx: Prisma.TransactionClient,
  before: Snapshot,
  after: Snapshot,
): Promise<void> {
  for (const r of newRows(before.prod, after.prod)) {
    await tx.productionEntry.create({
      data: {
        id: r.id, at: r.timestamp, poId: r.poId, batchId: r.batchId, productId: r.productId,
        processId: r.processId, operatorId: r.operatorId, qtyInput: r.qtyInput, qtyOk: r.qtyOk,
        qtyRework: r.qtyRework, qtyScrap: r.qtyScrap, note: r.note, status: r.status,
        cardStepId: r.cardStepId ?? "",
      },
    });
  }
  for (const r of newRows(before.qc, after.qc)) {
    await tx.qcEntry.create({
      data: {
        id: r.id, at: r.timestamp, poId: r.poId, batchId: r.batchId, productId: r.productId,
        stage: toPrismaQcStage(r.stage), refId: r.refId, qtyCheck: r.qtyCheck, qtyPass: r.qtyPass,
        qtyRework: r.qtyRework, qtyScrap: r.qtyScrap, operatorId: r.operatorId, note: r.note,
        status: r.status, cardStepId: r.cardStepId ?? "",
      },
    });
  }
  for (const r of newRows(before.fg, after.fg)) {
    await tx.finishedGood.create({
      data: {
        id: r.id, at: r.timestamp, poId: r.poId, batchId: r.batchId, productId: r.productId,
        qtyFg: r.qtyFg, refQcId: r.refQcId, label: r.label, note: r.note, status: r.status,
      },
    });
  }
  for (const r of newRows(before.rs, after.rs)) {
    await tx.reworkScrapLog.create({
      data: {
        id: r.id, at: r.timestamp, kind: r.kind, stage: r.stage, poId: r.poId, batchId: r.batchId,
        productId: r.productId, label: r.productLabel, refId: r.refId, qty: r.qty, reason: r.reason,
        handling: r.handling, note: r.note, operatorId: r.operatorId, status: r.status,
        causeProc: r.causeProc ?? "", targetProc: r.targetProc ?? "",
      },
    });
  }
  for (const r of newRows(before.rws, after.rws)) {
    await tx.reworkStep.create({
      data: {
        id: r.id, at: r.timestamp, cardId: r.cardId, proc: r.proc, round: r.round, operatorId: r.operatorId,
        productId: r.productId, qtyOk: r.qtyOk, qtyRework: r.qtyRework, qtyScrap: r.qtyScrap,
        qtySendBack: r.qtySendBack, targetProc: r.targetProc, causeProc: r.causeProc, reason: r.reason,
        handling: r.handling, note: r.note, status: r.status,
      },
    });
  }
  for (const r of newRows(before.rsh, after.rsh)) {
    await tx.handlingHistory.create({
      data: {
        id: r.id, at: r.timestamp, rsId: r.rsId, qtyDone: r.qtyDone, result: r.result, note: r.note,
        operatorId: r.operatorId, refMovementId: r.refMovementId, status: r.status,
      },
    });
  }
  for (const r of newRows(before.mov, after.mov)) {
    await tx.movement.create({
      data: {
        id: r.id, at: r.timestamp, poId: r.poId, batchId: r.batchId, productId: r.productId,
        fromProcess: r.fromProcess, toProcess: r.toProcess, type: r.type, qty: r.qty, refId: r.refId,
        operatorId: r.operatorId, note: r.note, status: r.status,
      },
    });
  }
  for (const r of newRows(before.ship, after.ship)) {
    await tx.shipment.create({
      data: {
        id: r.id, at: r.timestamp, fgId: r.fgId, poId: r.poId, productId: r.productId, qty: r.qty,
        destination: r.destination, docRef: r.docRef, note: r.note, status: r.status,
      },
    });
  }
  for (const r of newRows(before.pool, after.pool)) {
    await tx.sharedStock.create({
      data: {
        id: r.id, at: r.timestamp, stage: r.stage, key: r.key, baseCoat: r.baseCoat,
        qtyInput: r.qtyInput, qtyOk: r.qtyOk, qtyScrap: r.qtyScrap, operatorId: r.operatorId,
        note: r.note, status: r.status, needsCheck: r.needsCheck ?? false,
      },
    });
  }
  for (const r of newRows(before.checks, after.checks)) {
    await tx.poolCheck.create({
      data: {
        id: r.id, at: r.timestamp, stage: r.stage, key: r.key, baseCoat: r.baseCoat,
        qtyPass: r.qtyPass, qtyRework: r.qtyRework, qtyScrap: r.qtyScrap, operatorId: r.operatorId,
        note: r.note, status: r.status,
      },
    });
  }

  await persistStatusChanges(tx.productionEntry, before.prod, after.prod);
  await persistStatusChanges(tx.qcEntry, before.qc, after.qc);
  await persistStatusChanges(tx.finishedGood, before.fg, after.fg);
  await persistStatusChanges(tx.reworkScrapLog, before.rs, after.rs);
  await persistStatusChanges(tx.handlingHistory, before.rsh, after.rsh);
  await persistStatusChanges(tx.movement, before.mov, after.mov);
  await persistStatusChanges(tx.shipment, before.ship, after.ship);
  await persistStatusChanges(tx.sharedStock, before.pool, after.pool);
  await persistStatusChanges(tx.reworkStep, before.rws, after.rws);
  await persistStatusChanges(tx.poolCheck, before.checks, after.checks);

  const beforePo = new Map(before.pos.map((p) => [p.id, p]));
  for (const po of after.pos) {
    const prev = beforePo.get(po.id);
    if (prev && prev.status !== po.status) {
      await tx.productionOrder.update({
        where: { id: po.id },
        data: { status: toPrismaPoStatus(po.status) },
      });
    }
  }
}

/** Simpan jejak audit MesEngine (STATUS_PO/CANCEL) dan entri manual. */
export async function persistAudit(
  tx: Prisma.TransactionClient,
  entries: AuditEntry[],
  actor: string,
): Promise<void> {
  if (!entries.length) return;
  await tx.auditLog.createMany({
    data: entries.map((e) => ({
      at: e.at, actor, action: e.action, record: e.record, reason: e.reason, detail: e.detail,
    })),
  });
}
