import { GROUP_SIZE } from './config';
import { cardTotals, isCard, rejectPid, workProcs } from './rework';
import type { ReasonInput, ReasonLine, RshRow, RsRow, Snapshot } from './types';
import { act, byId, isInt, num, sum } from './util';

/** Alasan dan cara penanganan wajib bila ada rework atau scrap. */
export function rsCheck(d: ReasonInput, rw: number, sc: number, errs: string[]): void {
  const lines = (list: ReasonLine[], total: number, kind: string) => {
    if (list.some((l) => !l.reason || !l.handling || !isInt(l.qty) || l.qty <= 0)) errs.push(`Setiap baris ${kind} wajib berisi alasan, penanganan, dan jumlah lebih dari 0.`);
    else if (sum(list, (l) => l.qty) !== total) errs.push(`Jumlah per alasan ${kind} (${sum(list, (l) => l.qty)}) harus sama dengan total ${kind} (${total}).`);
  };
  if (d.reworkLines) lines(d.reworkLines, rw, 'rework');
  else if (rw > 0) { if (!d.reworkReason) errs.push('Pilih alasan rework.'); if (!d.reworkHandling) errs.push('Pilih cara penanganan rework.'); }
  if (d.scrapLines) lines(d.scrapLines, sc, 'scrap');
  else if (sc > 0) { if (!d.scrapReason) errs.push('Pilih alasan scrap.'); if (!d.scrapHandling) errs.push('Pilih rencana penanganan scrap.'); }
}

/** Penyebab dan tujuan rework harus divisi kerja yang sudah dilalui sampai titik tolakan. Kosong = alur lama. */
export function cardCheck(d: ReasonInput, stage: string, rework: number, errs: string[]): void {
  if (!(rework > 0)) return;
  const lines = d.reworkLines ?? [{ causeProc: d.reworkCause, targetProc: d.reworkTarget }];
  if (!lines.some((l) => l.causeProc || l.targetProc)) return;
  // Basecoat/Decal hanya menolak lewat pemeriksaan terima, bukan lewat input produksi.
  const pid = stage === 'Basecoat' || stage === 'Decal' ? '' : rejectPid(stage), allowed = workProcs(pid);
  if (!pid) errs.push('Rework hanya dicatat dari Topcoat, Assembly, QC 1, atau QC 2.');
  else if (lines.some((l) => !allowed.includes(l.causeProc ?? '') || (l.targetProc && !allowed.includes(l.targetProc))))
    errs.push('Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.');
}

export function productLabel(S: Snapshot, id: string): string {
  const p = byId(S.products, id);
  return p ? `${p.name} - ${p.variant} - ${p.color}${p.size === GROUP_SIZE ? '' : ` - ${p.size}`}` : id;
}

/** PO hanya menentukan warna akhir (glossy/doff dsb); ukuran baru ditentukan di Assembly. */
export function colorLabel(S: Snapshot, id: string): string {
  const p = byId(S.products, id);
  return p ? `${p.name} - ${p.variant} - ${p.color}` : id;
}

const SIZED_AT = ['P06', 'P07', 'Assembly', 'QC 2'];
/** Label produk di suatu tahap: ukuran hanya ditampilkan mulai Assembly. */
export const labelAt = (S: Snapshot, productId: string, stage: string) =>
  SIZED_AT.includes(stage) ? productLabel(S, productId) : colorLabel(S, productId);

export function rsDone(S: Snapshot, rsId: string): number {
  const row = byId(S.rs, rsId);
  if (row && isCard(row)) { const t = cardTotals(S, row); return t.exited + t.scrapped; }
  return sum(S.rsh.filter((h) => act(h) && h.rsId === rsId), (h) => h.qtyDone);
}

export type RsStatus = 'Menunggu' | 'Sebagian' | 'Selesai';
export function rsStatus(S: Snapshot, r: RsRow): { done: number; left: number; status: RsStatus } {
  const done = rsDone(S, r.id), left = Number(r.qty) - done;
  return { done, left, status: left <= 0 ? 'Selesai' : done > 0 ? 'Sebagian' : 'Menunggu' };
}

/** Item rework/scrap yang masih terbuka beserta sisa unit. */
export function rsOpen(S: Snapshot, kind?: 'Rework' | 'Scrap') {
  const out: { row: RsRow; left: number; status: RsStatus }[] = [];
  S.rs.filter(act).forEach((r) => {
    if (kind && r.kind !== kind) return;
    const s = rsStatus(S, r); if (s.left > 0) out.push({ row: r, left: s.left, status: s.status });
  });
  return out;
}

/** Baris log rework/scrap dari satu transaksi sumber (satu baris per jenis). ID diberikan oleh pemanggil. */
export interface RsSource { stage: string; poId?: string; batchId?: string; productId?: string; refId: string; rework: number; scrap: number; note?: string; operatorId?: string; reasons: ReasonInput }
export function buildRsRows(S: Snapshot, o: RsSource, newId: (n: number) => string, now: Date): RsRow[] {
  const rows: RsRow[] = []; const label = o.productId ? labelAt(S, o.productId, o.stage) : '';
  const { reworkCause, reworkTarget, reworkLines, scrapLines, reworkReason, reworkHandling, scrapReason, scrapHandling } = o.reasons;
  const groups: ['Rework' | 'Scrap', { qty: number; reason?: string; handling?: string; causeProc?: string; targetProc?: string }[]][] = [
    ['Rework', reworkLines ?? [{ qty: o.rework, reason: reworkReason, handling: reworkHandling, causeProc: reworkCause, targetProc: reworkTarget }]],
    ['Scrap', scrapLines ?? [{ qty: o.scrap, reason: scrapReason, handling: scrapHandling }]],
  ];
  groups.forEach(([kind, lines]) => lines.forEach(({ qty, reason, handling, causeProc, targetProc }) => {
    if (!(qty > 0)) return;
    rows.push({ id: newId(rows.length), timestamp: now, kind, stage: o.stage, poId: o.poId || '', batchId: o.batchId || '', productId: o.productId || '', productLabel: label, refId: o.refId, qty, reason: reason || '(tidak dicatat)', handling: handling || '(tidak dicatat)', note: o.note || '', operatorId: o.operatorId || '', status: 'AKTIF', ...(kind === 'Rework' && causeProc ? { causeProc, targetProc: targetProc || causeProc } : {}) });
  }));
  return rows;
}

export interface PenangananInput { rsId: string; qty: unknown; result: string; note?: string; operatorId?: string }
export function validatePenanganan(S: Snapshot, d: PenangananInput): { ok: boolean; errors: string[]; rs?: RsRow; left?: number } {
  const rs = S.rs.filter(act).find((r) => r.id === d.rsId);
  if (!rs) return { ok: false, errors: ['Item tidak ditemukan atau sudah dibatalkan.'] };
  const errs: string[] = []; const left = Number(rs.qty) - rsDone(S, rs.id); const q = num(d.qty as number);
  if (!isInt(d.qty as number) || q <= 0) errs.push('Jumlah harus bilangan bulat lebih dari 0.');
  else if (q > left) errs.push(`Jumlah (${q}) melebihi sisa yang belum ditangani (${left} unit).`);
  if (!d.result || !String(d.result).trim()) errs.push('Pilih/isi hasil penanganan.');
  if (rs.kind === 'Rework') errs.push('Rework selesai otomatis saat unitnya dikembalikan ke QC 1 lewat Input Perpindahan.');
  return { ok: errs.length === 0, errors: errs, rs, left };
}

/**
 * Saat unit rework dikembalikan ke QC 1 (RETURN), progres rework otomatis selesai.
 * Dialokasikan berurutan (FIFO) ke baris rework yang terbuka dari transaksi sumber perpindahan REWORK-nya.
 */
export function autoFromReturn(S: Snapshot, mv: { id: string; refId: string; qty: number; operatorId: string }, newId: (n: number) => string, now: Date): RshRow[] {
  const rwMov = byId(S.mov, mv.refId); if (!rwMov || rwMov.type !== 'REWORK') return [];
  const src = rwMov.refId; let left = Number(mv.qty); const out: RshRow[] = [];
  S.rs.filter(act).filter((r) => r.kind === 'Rework' && !isCard(r) && r.refId === src).forEach((r) => {
    if (left <= 0) return;
    const alreadyAuto = sum(out.filter((h) => h.rsId === r.id), (h) => h.qtyDone);
    const sisa = Number(r.qty) - rsDone(S, r.id) - alreadyAuto, a = Math.min(sisa, left); if (a <= 0) return; left -= a;
    out.push({ id: newId(out.length), timestamp: now, rsId: r.id, qtyDone: a, result: 'Selesai di-rework, kembali ke QC 1', note: '', operatorId: mv.operatorId || '', refMovementId: mv.id, status: 'AKTIF' });
  });
  return out;
}
