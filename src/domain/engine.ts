import { ID_PREFIX } from './config';
import { cloneSnap, ledger, ledgerDelta, nextPoStatus } from './ledger';
import { isCard } from './rework';
import { autoFromReturn, buildRsRows, cardCheck, productLabel, rsCheck, validatePenanganan } from './rs';
import type { Ctx, FgRow, MovRow, ProdRow, QcRow, ReasonInput, RshRow, Snapshot } from './types';
import { act, byId, effectiveNow, num } from './util';
import { validateMovement, validateProduction, validateQC, type MovInput, type ProdInput, type QcInput } from './validate';

export interface Result { ok: boolean; id?: string; fgId?: string | null; errors: string[]; message?: string }
export interface AuditEntry { at: Date; action: string; record: string; reason: string; detail: string }
type WithExtras<T> = T & ReasonInput & { tanggal?: string };

const fmt = (prefix: string, n: number) => `${prefix}-${String(n).padStart(6, '0')}`;
function maxSuffix(rows: { id: string }[]): number {
  let max = 0; rows.forEach((r) => { const m = String(r.id).match(/(\d+)$/); if (m) max = Math.max(max, parseInt(m[1], 10)); }); return max;
}
const fail = (errors: string[]): Result => ({ ok: false, errors, message: `DITOLAK:\n- ${errors.join('\n- ')}` });

/**
 * Orkestrasi transaksi dalam memori (tanpa database): validasi -> tulis -> catat rework/scrap -> perbarui status PO.
 * Versi Prisma memakai urutan langkah yang sama di dalam satu prisma.$transaction (lihat src/server/README).
 */
export class MesEngine {
  audit: AuditEntry[] = [];
  constructor(public S: Snapshot, private clock: () => Date = () => new Date()) {}

  private ctxFor(tanggal?: string): Ctx | null {
    const now = effectiveNow(this.clock(), tanggal); return now ? { now } : null;
  }
  private refresh(poId: string) {
    const po = byId(this.S.pos, poId); if (!po) return;
    const next = nextPoStatus(this.S, poId);
    if (next && next !== po.status) { this.audit.push({ at: this.clock(), action: 'STATUS_PO', record: poId, reason: 'Perubahan status otomatis', detail: `${po.status} -> ${next}` }); po.status = next as typeof po.status; }
  }
  private logRs(src: Parameters<typeof buildRsRows>[1], ctx: Ctx) {
    const base = maxSuffix(this.S.rs);
    const rows = buildRsRows(this.S, src, (n) => fmt(ID_PREFIX.rs, base + 1 + n), ctx.now);
    this.S.rs.push(...rows); return rows;
  }

  submitProduction(d: WithExtras<ProdInput>): Result {
    const ctx = this.ctxFor(d.tanggal); if (!ctx) return fail([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
    const cardErrs: string[] = [];
    cardCheck(d, byId(this.S.processes, d.processId)?.name ?? d.processId, num(d.qtyRework), cardErrs);
    if (cardErrs.length) return fail(cardErrs);
    const v = validateProduction(d, this.S, ctx); if (!v.ok) return fail(v.errors);
    const id = fmt(ID_PREFIX.prod, maxSuffix(this.S.prod) + 1);
    const row: ProdRow = { id, timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId: d.productId, processId: d.processId, operatorId: d.operatorId, qtyInput: num(d.qtyInput), qtyOk: num(d.qtyOk), qtyRework: num(d.qtyRework), qtyScrap: num(d.qtyScrap), note: d.note || '', status: 'AKTIF' };
    this.S.prod.push(row);
    const stage = byId(this.S.processes, d.processId)?.name ?? d.processId;
    this.logRs({ stage, poId: d.poId, batchId: d.batchId, productId: d.productId, refId: id, rework: row.qtyRework, scrap: row.qtyScrap, note: d.note, operatorId: d.operatorId, reasons: d }, ctx);
    this.refresh(d.poId);
    return { ok: true, id, errors: [], message: `Tersimpan: ${id}` };
  }

  submitMovement(d: WithExtras<MovInput>): Result {
    const ctx = this.ctxFor(d.tanggal); if (!ctx) return fail([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
    const v = validateMovement(d, this.S, ctx); if (!v.ok) return fail(v.errors);
    const id = fmt(ID_PREFIX.mov, maxSuffix(this.S.mov) + 1);
    const row: MovRow = { id, timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId: d.productId, fromProcess: d.fromProcess, toProcess: d.toProcess, type: d.type as MovRow['type'], qty: num(d.qty), refId: d.refId, operatorId: d.operatorId, note: d.note || '', status: 'AKTIF' };
    this.S.mov.push(row);
    this.refresh(d.poId);
    if (row.type === 'RETURN') {
      const base = maxSuffix(this.S.rsh);
      const hist: RshRow[] = autoFromReturn(this.S, row, (n) => fmt(ID_PREFIX.rsh, base + 1 + n), ctx.now);
      this.S.rsh.push(...hist);
    }
    return { ok: true, id, errors: [], message: `Tersimpan: ${id}` };
  }

  submitQC(d: WithExtras<QcInput>): Result {
    const ctx = this.ctxFor(d.tanggal); if (!ctx) return fail([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
    const v = validateQC(d, this.S, ctx);
    const errs = v.ok ? [] : v.errors.slice(); rsCheck(d, num(d.qtyRework), num(d.qtyScrap), errs);
    cardCheck(d, d.stage, num(d.qtyRework), errs);
    if (errs.length) return fail(errs);
    const id = fmt(ID_PREFIX.qc, maxSuffix(this.S.qc) + 1);
    const row: QcRow = { id, timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId: d.productId, stage: d.stage as QcRow['stage'], refId: d.refId, qtyCheck: num(d.qtyCheck), qtyPass: num(d.qtyPass), qtyRework: num(d.qtyRework), qtyScrap: num(d.qtyScrap), operatorId: d.operatorId, note: d.note || '', status: 'AKTIF' };
    this.S.qc.push(row);
    this.logRs({ stage: d.stage, poId: d.poId, batchId: d.batchId, productId: d.productId, refId: id, rework: row.qtyRework, scrap: row.qtyScrap, note: d.note, operatorId: d.operatorId, reasons: d }, ctx);
    let fgId: string | null = null;
    if (d.stage === 'QC 2' && row.qtyPass > 0) fgId = this.createFg(row, d, ctx);
    this.refresh(d.poId);
    return { ok: true, id, fgId, errors: [], message: `Tersimpan: ${id}${fgId ? ` | Finished Goods otomatis: ${fgId}` : ''}` };
  }

  /** Finished Goods hanya dari QC 2 Pass, tepat satu kali per QC. Ukuran FG = ukuran yang dicatat di Assembly. */
  private createFg(q: QcRow, d: QcInput, ctx: Ctx): string {
    if (this.S.fg.some((f) => act(f) && f.refQcId === q.id)) throw new Error(`Finished Goods untuk ${q.id} sudah ada. Pembuatan ganda ditolak.`);
    const id = fmt(ID_PREFIX.fg, maxSuffix(this.S.fg) + 1);
    const asm = this.S.prod.find((r) => r.id === d.refId);
    const productId = asm && asm.productId ? asm.productId : d.productId;
    const fg: FgRow = { id, timestamp: ctx.now, poId: d.poId, batchId: d.batchId, productId, qtyFg: q.qtyPass, refQcId: q.id, label: productLabel(this.S, productId), note: 'Otomatis dari QC 2 Pass', status: 'AKTIF' };
    this.S.fg.push(fg); return id;
  }

  /** Tutup penanganan scrap (rework selesai otomatis lewat perpindahan RETURN). */
  submitPenanganan(d: { rsId: string; qty: unknown; result: string; note?: string; operatorId?: string; tanggal?: string }): Result {
    const ctx = this.ctxFor(d.tanggal); if (!ctx) return fail([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
    const v = validatePenanganan(this.S, d); if (!v.ok) return fail(v.errors);
    const id = fmt(ID_PREFIX.rsh, maxSuffix(this.S.rsh) + 1), q = num(d.qty as number);
    this.S.rsh.push({ id, timestamp: ctx.now, rsId: d.rsId, qtyDone: q, result: String(d.result).trim(), note: d.note || '', operatorId: d.operatorId || '', refMovementId: '', status: 'AKTIF' });
    return { ok: true, id, errors: [], message: `Tersimpan: ${q} unit ${v.rs!.kind.toLowerCase()} selesai ditangani (${String(d.result).trim()}). Sisa ${v.left! - q} unit.` };
  }

  /** Batalkan transaksi (tanpa menghapus baris): alasan wajib, tidak boleh merusak konsistensi, riwayat ikut dibatalkan. */
  cancel(kind: 'prod' | 'mov' | 'qc' | 'ship' | 'rsh', recordId: string, reason: string): Result {
    if (!reason || !String(reason).trim()) return fail(['alasan pembatalan wajib diisi.']);
    const S = this.S, at = this.clock();
    if (kind === 'rsh') {
      const h = S.rsh.find((x) => x.id === recordId);
      if (!h || h.status !== 'AKTIF') return fail([`riwayat ${recordId} tidak ditemukan atau sudah dibatalkan.`]);
      if (h.refMovementId) return fail([`riwayat ini otomatis dari perpindahan ${h.refMovementId}. Batalkan perpindahan itu.`]);
      h.status = 'VOID'; this.audit.push({ at, action: 'CANCEL', record: recordId, reason: String(reason).trim(), detail: `Status AKTIF -> VOID; RS=${h.rsId}` });
      return { ok: true, errors: [], message: `${recordId} dibatalkan.` };
    }
    const rows = (kind === 'prod' ? S.prod : kind === 'mov' ? S.mov : kind === 'qc' ? S.qc : S.ship) as { id: string; status: string; poId: string }[];
    const t = rows.find((x) => x.id === recordId);
    if (!t) return fail([`ID ${recordId} tidak ditemukan.`]);
    if (t.status !== 'AKTIF') return fail([`${recordId} berstatus ${t.status} (sudah dibatalkan).`]);
    const fgs = kind === 'qc' ? S.fg.filter((f) => act(f) && f.refQcId === recordId) : [];
    for (const f of fgs) {
      const sp = S.ship.filter((s) => act(s) && s.fgId === f.id);
      if (sp.length) return fail([`lot Finished Goods ${f.id} sudah memiliki pengiriman (${sp.map((s) => s.id).join(', ')}). Batalkan pengirimannya terlebih dulu.`]);
    }
    // Kartu rework dari transaksi ini ikut batal, asalkan belum ada yang mengerjakannya.
    const cards = kind === 'prod' || kind === 'qc' ? S.rs.filter((r) => act(r) && r.refId === recordId && isCard(r)).map((r) => r.id) : [];
    if (S.rws.some((s) => act(s) && cards.includes(s.cardId))) return fail([`Rework dari ${recordId} sudah dikerjakan. Batalkan langkah rework-nya dulu.`]);
    const delta = ledgerDelta(S, (C) => {
      C.rs.forEach((r) => { if (cards.includes(r.id)) r.status = 'VOID'; });
      const arr = (kind === 'prod' ? C.prod : kind === 'mov' ? C.mov : kind === 'qc' ? C.qc : C.ship) as { id: string; status: 'AKTIF' | 'VOID' }[];
      arr.find((x) => x.id === recordId)!.status = 'VOID';
      C.fg.forEach((f) => { if (f.refQcId === recordId) f.status = 'VOID'; });
    }, t.poId);
    if (delta.errors.length) return { ok: false, errors: delta.errors, message: `DITOLAK: pembatalan membuat data tidak konsisten. Batalkan transaksi turunan terlebih dulu.\n- ${delta.errors.join('\n- ')}` };
    (t as { status: string }).status = 'VOID';
    fgs.forEach((f) => { f.status = 'VOID'; this.audit.push({ at, action: 'CANCEL', record: f.id, reason: `Otomatis: QC 2 sumber ${recordId} dibatalkan`, detail: `Qty_FG=${f.qtyFg}` }); });
    if (kind === 'prod' || kind === 'qc') {
      const mine = S.rs.filter((r) => r.refId === recordId); const ids = mine.map((r) => r.id);
      S.rsh.filter((h) => act(h) && ids.includes(h.rsId)).forEach((h) => { h.status = 'VOID'; });
      mine.forEach((r) => { r.status = 'VOID'; });
    }
    if (kind === 'mov' && (t as unknown as MovRow).type === 'RETURN') S.rsh.filter((h) => act(h) && h.refMovementId === recordId).forEach((h) => { h.status = 'VOID'; });
    this.audit.push({ at, action: 'CANCEL', record: recordId, reason: String(reason).trim(), detail: `Status AKTIF -> VOID; PO=${t.poId}` });
    this.refresh(t.poId);
    return { ok: true, errors: [], message: `${recordId} dibatalkan. Catat transaksi pengganti dengan Keterangan "Pengganti ${recordId}".` };
  }

  ledgerOf(poId: string) { return ledger(this.S, poId); }
  snapshotCopy() { return cloneSnap(this.S); }
}
