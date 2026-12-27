/**
 * Pemeriksaan terima stok bersama: divisi penerima menyatakan lolos, rework, atau scrap atas hasil
 * divisi sebelumnya. Rework menjadi kartu tanpa PO yang titik tolakannya divisi pemeriksa.
 */
import { DUP_WINDOW_MIN, ID_PREFIX, P } from './config';
import { jakartaDay } from './jadwal/tanggal';
import { CHECKER, poolStock, poolWaiting, type PoolStock } from './pool';
import { isCard, workProcs } from './rework';
import { buildRsRows } from './rs';
import type { PoolCheckRow, PoolStage, RsRow, Snapshot } from './types';
import { act, byId, isInt, nextId } from './util';

export interface CheckInput {
  stage: PoolStage; key: string; operatorId: string; qtyPass: number; qtyRework: number; qtyScrap: number;
  causeProc?: string; targetProc?: string; reason?: string; handling?: string;
  scrapReason?: string; scrapHandling?: string; note?: string; tanggal?: string;
}

const MAKERS: Record<string, PoolStage> = { [P.BUFFING]: 'Buffing', [P.BASECOAT]: 'Basecoat', [P.DECAL]: 'Decal' };
/** Nama titik tolakan yang dikenal `rejectPid`. */
const CHECK_NAME: Record<PoolStage, string> = { Buffing: 'Basecoat', Basecoat: 'Decal', Decal: 'Topcoat' };

/** Divisi yang bisa menjadi penyebab atau tujuan rework: semua sebelum pemeriksa. */
export const poolCauses = (stage: PoolStage): string[] => workProcs(CHECKER[stage]!).filter((w) => w < CHECKER[stage]!);

/** True bila sebuah saldo menjadi (lebih) minus, artinya hasil yang dibatalkan sudah dipakai. */
export function shortfall(before: PoolStock, after: PoolStock): boolean {
  const worse = (a: number, b: number) => b < 0 && b < a;
  return worse(before.buf, after.buf)
    || Object.entries(after.cat).some(([k, v]) => worse(before.cat[k] ?? 0, v))
    || Object.entries(after.decal).some(([k, v]) => worse(before.decal[k] ?? 0, v));
}

export type CheckPlan = { errors: string[] } | { errors: []; row: PoolCheckRow; rs: RsRow[] };

export function planCheck(S: Snapshot, d: CheckInput, now: Date): CheckPlan {
  const errs: string[] = [], qty = [d.qtyPass, d.qtyRework, d.qtyScrap];
  const fail = () => ({ errors: errs });
  if (!CHECK_NAME[d.stage]) { errs.push('Tahap tidak dikenal.'); return fail(); }
  if (qty.some((q) => !isInt(q) || q < 0)) { errs.push('Jumlah harus bilangan bulat, tidak boleh negatif.'); return fail(); }
  const total = d.qtyPass + d.qtyRework + d.qtyScrap;
  const lot = poolWaiting(S).find((l) => l.stage === d.stage && l.key === d.key);
  if (total <= 0) errs.push('Jumlah harus lebih dari 0.');
  else if (total > (lot?.qty ?? 0)) errs.push(`Jumlah melebihi yang menunggu diperiksa (${lot?.qty ?? 0} pcs).`);
  const checker = CHECKER[d.stage]!;
  const op = byId(S.operators, d.operatorId);
  if (!op) errs.push(`Operator_ID tidak valid: ${d.operatorId}`);
  else if (!op.active) errs.push(`Operator ${op.id} tidak aktif.`);
  else if (op.processId !== checker) errs.push(`Operator ${op.id} bertugas di ${op.processId}, bukan ${checker}.`);

  const causes = poolCauses(d.stage);
  const cause = d.causeProc || causes.at(-1)!;
  const target = d.targetProc || cause;
  if ((d.qtyRework || d.qtyScrap) && !causes.includes(cause)) errs.push('Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.');
  else if (d.qtyRework && !causes.includes(target)) errs.push('Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.');
  if (d.qtyRework) {
    if (!d.reason) errs.push('Pilih alasan rework.');
    if (!d.handling) errs.push('Pilih cara penanganan rework.');
  }
  if (d.qtyScrap) {
    if (!d.scrapReason) errs.push('Pilih alasan scrap.');
    if (!d.scrapHandling) errs.push('Pilih rencana penanganan scrap.');
  }
  if (lot && jakartaDay(now) < jakartaDay(lot.oldestAt)) errs.push('Tanggal sebelum hasil dikerjakan.');
  const note = d.note || '';
  const dup = S.checks.find((c) => act(c) && Math.abs(now.getTime() - c.timestamp.getTime()) <= DUP_WINDOW_MIN * 60000 &&
    c.stage === d.stage && c.key === d.key && c.qtyPass === d.qtyPass && c.qtyRework === d.qtyRework &&
    c.qtyScrap === d.qtyScrap && c.operatorId === d.operatorId && c.note === note);
  if (dup && !errs.length) errs.push(`Transaksi duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir. Ubah Keterangan bila memang transaksi terpisah.`);
  if (errs.length) return fail();

  const row: PoolCheckRow = { id: nextId(ID_PREFIX.check, S.checks), timestamp: now, status: 'AKTIF', stage: d.stage, key: d.key, baseCoat: lot!.baseCoat, qtyPass: d.qtyPass, qtyRework: d.qtyRework, qtyScrap: d.qtyScrap, operatorId: d.operatorId, note };
  const rs: RsRow[] = [];
  const add = (stage: string, rework: number, scrap: number) => {
    const work = { ...S, rs: [...S.rs, ...rs] };
    rs.push(...buildRsRows(work, { stage, refId: row.id, rework, scrap, note, operatorId: d.operatorId, reasons: { reworkCause: cause, reworkTarget: target, reworkReason: d.reason, reworkHandling: d.handling, scrapReason: d.scrapReason, scrapHandling: d.scrapHandling } }, () => nextId(ID_PREFIX.rs, work.rs), now));
  };
  if (d.qtyRework) add(CHECK_NAME[d.stage], d.qtyRework, 0);
  if (d.qtyScrap) add(MAKERS[cause]!, 0, d.qtyScrap);
  return { errors: [], row, rs };
}

/** Kartu rework (AKTIF) yang lahir dari satu pemeriksaan. */
export const checkCards = (S: Snapshot, checkId: string): string[] => S.rs.filter((r) => act(r) && r.refId === checkId && isCard(r)).map((r) => r.id);

/** Stok setelah perubahan `mutate` pada salinan; dipakai untuk menolak pembatalan yang membuat stok minus. */
export function poolShortfall(S: Snapshot, clone: Snapshot, mutate: (C: Snapshot) => void): boolean {
  mutate(clone);
  return shortfall(poolStock(S), poolStock(clone));
}
