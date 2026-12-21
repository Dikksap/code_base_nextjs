import { DUP_WINDOW_MIN, P, PO_OPEN, QC_PROC } from './config';
import { ledgerDelta } from './ledger';
import { isCard } from './rework';
import type { Check, Ctx, MovRow, Num, ProdRow, QcRow, Snapshot } from './types';
import { act, byId, isInt, num } from './util';

/* ---------- DTO input form (camelCase; label kolom lama dipakai di pesan galat) ---------- */
export interface ProdInput { poId: string; batchId: string; productId: string; processId: string; operatorId: string; qtyInput: Num; qtyOk: Num; qtyRework: Num; qtyScrap: Num; note?: string }
export interface MovInput { poId: string; batchId: string; productId: string; fromProcess: string; toProcess: string; type: string; qty: Num; refId: string; operatorId: string; note?: string }
export interface QcInput { poId: string; batchId: string; productId: string; stage: string; refId: string; qtyCheck: Num; qtyPass: Num; qtyRework: Num; qtyScrap: Num; operatorId: string; note?: string }

const REPAIR_MSG = 'Repair tidak dipakai lagi. Pilih Rework (dikerjakan ulang) atau Scrap (dibuang).';

function checkQtyFields(d: Record<string, Num>, names: [string, string][], errs: string[]) {
  names.forEach(([label, key]) => {
    if (!isInt(d[key])) errs.push(`${label} harus bilangan bulat.`);
    else if (num(d[key]) < 0) errs.push(`${label} tidak boleh negatif.`);
  });
}

export function sameGroup(S: Snapshot, a: string, b: string): boolean {
  const pa = byId(S.products, a), pb = byId(S.products, b);
  return !!pa && !!pb && pa.name === pb.name && pa.variant === pb.variant && pa.color === pb.color;
}

function checkPO(S: Snapshot, d: { poId: string; batchId: string; productId: string }, errs: string[]) {
  const po = byId(S.pos, d.poId);
  if (!po) { errs.push(`PO_ID tidak valid: ${d.poId}`); return null; }
  if (!(PO_OPEN as readonly string[]).includes(po.status)) errs.push(`PO ${po.id} berstatus ${po.status} dan tidak menerima transaksi baru (harus Released/In Progress).`);
  if (String(po.batchId) !== String(d.batchId)) errs.push(`Batch_ID ${d.batchId} tidak sesuai dengan PO (${po.batchId}).`);
  if (String(po.productId) !== String(d.productId) && !sameGroup(S, po.productId, d.productId)) errs.push(`Product_ID ${d.productId} tidak sesuai dengan PO (${po.productId}).`);
  if (!byId(S.products, d.productId)) errs.push('Product_ID tidak ada di MASTER_PRODUK.');
  return po;
}

function checkOperator(S: Snapshot, opId: string, procId: string | null, errs: string[]) {
  const op = byId(S.operators, opId);
  if (!op) { errs.push(`Operator_ID tidak valid: ${opId}`); return null; }
  if (!op.active) errs.push(`Operator ${opId} tidak aktif.`);
  if (procId && String(op.processId) !== String(procId)) errs.push(`Operator ${opId} bertugas di ${op.processId}, bukan ${procId}.`);
  return op;
}

/** Transaksi persis sama dalam 10 menit terakhir dianggap duplikat (klik ganda). */
function isDuplicate<T extends { status: 'AKTIF' | 'VOID'; timestamp: Date }>(rows: T[], d: Record<string, unknown>, fields: [string, string][], ctx: Ctx): T | null {
  const now = ctx.now.getTime(), win = DUP_WINDOW_MIN * 60000;
  for (const r of rows) {
    if (!act(r)) continue;
    const t = r.timestamp instanceof Date ? r.timestamp.getTime() : new Date(r.timestamp).getTime();
    if (Math.abs(now - t) > win) continue;
    const rec = r as unknown as Record<string, unknown>;
    const same = fields.every(([rk, dk]) => String(rec[rk] === undefined ? '' : rec[rk]) === String(d[dk] === undefined ? '' : d[dk]));
    if (same) return r;
  }
  return null;
}

export function validateProcessSequence(fromId: string, toId: string, type: string): { ok: boolean; error?: string } {
  if (!['NORMAL', 'REPAIR', 'REWORK', 'RETURN'].includes(type)) return { ok: false, error: `Movement_Type tidak valid: ${type}` };
  if (toId === P.FG || fromId === P.FG) return { ok: false, error: 'Finished Goods hanya dihasilkan otomatis dari QC 2 Pass, bukan lewat perpindahan.' };
  const from7 = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07'];
  if (type === 'NORMAL') {
    const NEXT: Record<string, string> = { P01: 'P02', P02: 'P03', P03: 'P04', P04: 'P05', P05: 'P06', P06: 'P07' };
    if (NEXT[fromId] === toId) return { ok: true };
    if (toId === P.ASSEMBLY && fromId !== P.QC1) return { ok: false, error: 'Barang tidak boleh masuk Assembly sebelum lolos QC 1.' };
    return { ok: false, error: `Alur NORMAL ${fromId} -> ${toId} tidak sesuai urutan proses.` };
  }
  if (type === 'REPAIR') return toId === 'P09' && from7.includes(fromId) ? { ok: true } : { ok: false, error: 'REPAIR harus dari tahapan produksi/QC menuju P09 (Repair).' };
  if (type === 'REWORK') return toId === P.REWORK && from7.includes(fromId) ? { ok: true } : { ok: false, error: 'REWORK harus dari tahapan produksi/QC menuju P10 (Rework).' };
  if (type === 'RETURN') return (fromId === 'P09' || fromId === P.REWORK) && toId === P.QC1 ? { ok: true } : { ok: false, error: 'RETURN hanya dari Repair/Rework (P09/P10) kembali ke QC 1 (P05).' };
  return { ok: false, error: 'Alur tidak dikenal.' };
}

export function validateProduction(d: ProdInput, S: Snapshot, ctx: Ctx): Check {
  const errs: string[] = [];
  ([['PO_ID', d.poId], ['Batch_ID', d.batchId], ['Product_ID', d.productId], ['Process_ID', d.processId], ['Operator_ID', d.operatorId]] as [string, string][]).forEach(([l, v]) => { if (!v) errs.push(`${l} wajib diisi.`); });
  checkQtyFields(d as unknown as Record<string, Num>, [['Qty_Input', 'qtyInput'], ['Qty_OK', 'qtyOk'], ['Qty_Rework', 'qtyRework'], ['Qty_Scrap', 'qtyScrap']], errs);
  if (errs.length) return { ok: false, errors: errs };
  if (num(d.qtyInput) <= 0) errs.push('Qty_Input harus lebih dari 0.');
  const outSum = num(d.qtyOk) + num(d.qtyRework) + num(d.qtyScrap);
  if (num(d.qtyInput) !== outSum) errs.push(`Qty_Input (${d.qtyInput}) harus sama dengan total OK+Rework+Scrap (${outSum}).`);
  ([['Qty_OK', d.qtyOk], ['Qty_Rework', d.qtyRework], ['Qty_Scrap', d.qtyScrap]] as [string, Num][]).forEach(([l, v]) => { if (num(v) > num(d.qtyInput)) errs.push(`${l} melebihi Qty_Input.`); });
  checkPO(S, d, errs);
  const pr = byId(S.processes, d.processId);
  if (!pr) errs.push(`Process_ID tidak valid: ${d.processId}`);
  else {
    if (pr.kind !== 'Produksi') errs.push(`Proses ${d.processId} (${pr.name}) bukan proses produksi. Gunakan Input QC / Perpindahan.`);
    if (!pr.active) errs.push(`Proses ${d.processId} tidak aktif.`);
  }
  checkOperator(S, d.operatorId, d.processId, errs);
  if (errs.length) return { ok: false, errors: errs };
  const dup = isDuplicate(S.prod, d as unknown as Record<string, unknown>, [['poId', 'poId'], ['batchId', 'batchId'], ['processId', 'processId'], ['operatorId', 'operatorId'], ['qtyInput', 'qtyInput'], ['qtyOk', 'qtyOk'], ['qtyRework', 'qtyRework'], ['qtyScrap', 'qtyScrap'], ['note', 'note']], ctx);
  if (dup) errs.push(`Transaksi duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir. Ubah Keterangan bila memang transaksi terpisah.`);
  if (errs.length) return { ok: false, errors: errs };
  const cand = candidateProd(d, ctx);
  const delta = ledgerDelta(S, (C) => { C.prod.push(cand); }, d.poId);
  return { ok: delta.errors.length === 0, errors: delta.errors };
}
export function candidateProd(d: ProdInput, ctx: Ctx): ProdRow {
  return { id: '(baru)', timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId: d.productId, processId: d.processId, operatorId: d.operatorId, qtyInput: num(d.qtyInput), qtyOk: num(d.qtyOk), qtyRework: num(d.qtyRework), qtyScrap: num(d.qtyScrap), note: d.note || '', status: 'AKTIF' };
}

export function validateMovement(d: MovInput, S: Snapshot, ctx: Ctx): Check {
  const errs: string[] = [];
  ([['PO_ID', d.poId], ['Batch_ID', d.batchId], ['Product_ID', d.productId], ['From_Process', d.fromProcess], ['To_Process', d.toProcess], ['Movement_Type', d.type], ['Reference_Transaction_ID', d.refId], ['Operator_ID', d.operatorId]] as [string, string][]).forEach(([l, v]) => { if (!v) errs.push(`${l} wajib diisi.`); });
  if (!isInt(d.qty) || num(d.qty) <= 0) errs.push('Qty harus bilangan bulat lebih dari 0 (tidak boleh negatif/nol).');
  if (errs.length) return { ok: false, errors: errs };
  checkPO(S, d, errs);
  const seq = validateProcessSequence(d.fromProcess, d.toProcess, d.type); if (!seq.ok) errs.push(seq.error!);
  if (d.type === 'REPAIR') errs.push('Perpindahan ke Repair tidak dipakai lagi. Gunakan Rework.');
  checkOperator(S, d.operatorId, null, errs);
  const refAll = byId(S.prod, d.refId) || byId(S.qc, d.refId) || byId(S.mov, d.refId);
  if (!refAll) errs.push(`Reference_Transaction_ID tidak ditemukan: ${d.refId}.`);
  else {
    if (!act(refAll)) errs.push(`Referensi ${d.refId} sudah dibatalkan.`);
    if (refAll.poId !== d.poId) errs.push(`Referensi ${d.refId} milik PO ${refAll.poId}, bukan ${d.poId}.`);
  }
  if (d.type === 'REWORK' && S.rs.some((r) => act(r) && r.refId === d.refId && isCard(r))) errs.push('Rework ini sudah punya kartu; kerjakan lewat antrean rework.');
  if (errs.length) return { ok: false, errors: errs };
  const dup = isDuplicate(S.mov, d as unknown as Record<string, unknown>, [['poId', 'poId'], ['fromProcess', 'fromProcess'], ['toProcess', 'toProcess'], ['type', 'type'], ['qty', 'qty'], ['refId', 'refId'], ['note', 'note']], ctx);
  if (dup) errs.push(`Perpindahan duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir.`);
  if (errs.length) return { ok: false, errors: errs };
  const cand = candidateMov(d, ctx);
  const delta = ledgerDelta(S, (C) => { C.mov.push(cand); }, d.poId);
  return { ok: delta.errors.length === 0, errors: delta.errors };
}
export function candidateMov(d: MovInput, ctx: Ctx): MovRow {
  return { id: '(baru)', timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId: d.productId, fromProcess: d.fromProcess, toProcess: d.toProcess, type: d.type as MovRow['type'], qty: num(d.qty), refId: d.refId, operatorId: d.operatorId, note: d.note || '', status: 'AKTIF' };
}

export function validateQC(d: QcInput, S: Snapshot, ctx: Ctx): Check {
  const errs: string[] = [];
  ([['PO_ID', d.poId], ['Batch_ID', d.batchId], ['Product_ID', d.productId], ['QC_Stage', d.stage], ['Reference_Transaction_ID', d.refId], ['Operator_ID', d.operatorId]] as [string, string][]).forEach(([l, v]) => { if (!v) errs.push(`${l} wajib diisi.`); });
  checkQtyFields(d as unknown as Record<string, Num>, [['Qty_Check', 'qtyCheck'], ['Qty_Pass', 'qtyPass'], ['Qty_Rework', 'qtyRework'], ['Qty_Scrap', 'qtyScrap']], errs);
  if (d.stage && !QC_PROC[d.stage]) errs.push('QC_Stage harus "QC 1" atau "QC 2".');
  if (errs.length) return { ok: false, errors: errs };
  if (num(d.qtyCheck) <= 0) errs.push('Qty_Check harus lebih dari 0.');
  const sumv = num(d.qtyPass) + num(d.qtyRework) + num(d.qtyScrap);
  if (num(d.qtyCheck) !== sumv) errs.push(`Qty_Check (${d.qtyCheck}) harus sama dengan Pass+Rework+Scrap (${sumv}).`);
  checkPO(S, d, errs);
  checkOperator(S, d.operatorId, QC_PROC[d.stage], errs);
  const ref = byId(S.prod, d.refId) || byId(S.mov, d.refId);
  if (!ref) errs.push(`Reference_Transaction_ID tidak ditemukan: ${d.refId}.`);
  else if (!act(ref)) errs.push(`Referensi ${d.refId} sudah dibatalkan.`);
  else if (ref.poId !== d.poId) errs.push(`Referensi ${d.refId} milik PO ${ref.poId}.`);
  if (errs.length) return { ok: false, errors: errs };
  const dup = isDuplicate(S.qc, d as unknown as Record<string, unknown>, [['poId', 'poId'], ['stage', 'stage'], ['refId', 'refId'], ['qtyCheck', 'qtyCheck'], ['qtyPass', 'qtyPass'], ['qtyRework', 'qtyRework'], ['qtyScrap', 'qtyScrap'], ['note', 'note']], ctx);
  if (dup) errs.push(`Transaksi QC duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir.`);
  if (errs.length) return { ok: false, errors: errs };
  const cand = candidateQc(d, ctx);
  const delta = ledgerDelta(S, (C) => { C.qc.push(cand); }, d.poId);
  return { ok: delta.errors.length === 0, errors: delta.errors };
}
export function candidateQc(d: QcInput, ctx: Ctx): QcRow {
  return { id: '(baru)', timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId: d.productId, stage: d.stage as QcRow['stage'], refId: d.refId, qtyCheck: num(d.qtyCheck), qtyPass: num(d.qtyPass), qtyRework: num(d.qtyRework), qtyScrap: num(d.qtyScrap), operatorId: d.operatorId, note: d.note || '', status: 'AKTIF' };
}
export { REPAIR_MSG };
