/** Menulis rencana impor ke database dalam satu transaksi. Tanpa commit: tidak menulis apa pun. */
import type { PrismaClient } from "../../src/generated/prisma/client";
import type { ImportData } from "./plan";

export const counts = (d: ImportData): [string, number][] => [
  ["ProductionOrder", d.pos.length], ["ProductionEntry", d.productions.length], ["Movement", d.movements.length],
  ["QcEntry", d.qcs.length], ["FinishedGood", d.finishedGoods.length], ["Shipment", d.shipments.length],
  ["ReworkScrapLog", d.reworkScrap.length], ["HandlingHistory", d.handling.length], ["SharedStock", d.pool.length],
  ["Downtime", d.downtime.length], ["ScheduleSetting", 1], ["DivisionCapacity", d.divisions.length],
  ["CapacityFormSetting", 1], ["Holiday", d.holidays.length], ["DailyCapacityLog", d.daily.length], ["VarianceNote", d.notes.length], ["AuditLog", d.audit.length],
];

/**
 * ID transaksi dibuat terpisah di web dan di sheet. Bila ID yang sama sudah ada dengan waktu berbeda,
 * itu transaksi lain: impor dibatalkan daripada menimpa input web.
 */
function assertSameRow(table: string, incoming: { id: string; at: Date }[], existing: { id: string; at: Date }[]) {
  const at = new Map(existing.map((r) => [r.id, r.at.getTime()]));
  const clash = incoming.filter((r) => at.has(r.id) && Math.abs(at.get(r.id)! - r.at.getTime()) > 2000).map((r) => r.id);
  if (clash.length) throw new Error(`${table}: ID ${clash.join(", ")} sudah dipakai transaksi lain di database. Impor dibatalkan.`);
}

export async function applyPlan(db: PrismaClient, data: ImportData, commit: boolean): Promise<boolean> {
  if (!commit) return false;
  await db.$transaction(async (tx) => {
    const select = { id: true, at: true } as const;
    assertSameRow("ProductionEntry", data.productions, await tx.productionEntry.findMany({ select }));
    assertSameRow("Movement", data.movements, await tx.movement.findMany({ select }));
    assertSameRow("QcEntry", data.qcs, await tx.qcEntry.findMany({ select }));
    assertSameRow("FinishedGood", data.finishedGoods, await tx.finishedGood.findMany({ select }));
    assertSameRow("Shipment", data.shipments, await tx.shipment.findMany({ select }));
    assertSameRow("ReworkScrapLog", data.reworkScrap, await tx.reworkScrapLog.findMany({ select }));
    assertSameRow("HandlingHistory", data.handling, await tx.handlingHistory.findMany({ select }));
    assertSameRow("SharedStock", data.pool, await tx.sharedStock.findMany({ select }));

    for (const r of data.pos) await tx.productionOrder.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.productions) await tx.productionEntry.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.movements) await tx.movement.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.qcs) await tx.qcEntry.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.finishedGoods) await tx.finishedGood.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.shipments) await tx.shipment.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.reworkScrap) await tx.reworkScrapLog.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.handling) await tx.handlingHistory.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.pool) await tx.sharedStock.upsert({ where: { id: r.id }, update: r, create: r });
    for (const r of data.downtime) await tx.downtime.upsert({ where: { code: r.code }, update: r, create: r });

    await tx.scheduleSetting.upsert({ where: { id: 1 }, update: data.setting, create: { id: 1, ...data.setting } });
    for (const r of data.divisions) await tx.divisionCapacity.upsert({ where: { key: r.key }, update: r, create: r });
    await tx.capacityFormSetting.upsert({ where: { id: 1 }, update: data.capacityForm, create: { id: 1, ...data.capacityForm } });
    for (const r of data.holidays) await tx.holiday.upsert({ where: { date: r.date }, update: {}, create: r });
    for (const r of data.daily) {
      await tx.dailyCapacityLog.upsert({ where: { date_division: { date: r.date, division: r.division } }, update: r, create: r });
    }
    await tx.varianceNote.createMany({ data: data.notes, skipDuplicates: true });
    // Log audit tidak punya ID tetap: baris yang sudah ada (waktu, pengguna, aksi, record sama) dilewati.
    const key = (r: { at: Date; actor: string; action: string; record: string }) => `${r.at.getTime()}|${r.actor}|${r.action}|${r.record}`;
    const logged = new Set((await tx.auditLog.findMany()).map(key));
    await tx.auditLog.createMany({ data: data.audit.filter((r) => !logged.has(key(r))) });
  }, { timeout: 60_000 });
  return true;
}
