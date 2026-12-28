import { checkCards, planCheck, poolShortfall, type CheckInput } from './check';
import { DUP_WINDOW_MIN, ID_PREFIX, P, PO_OPEN, QC_SOURCE_PROC } from './config';
import { jakartaDay } from './jadwal/tanggal';
import { cloneSnap, ledger, ledgerDelta, newErrors, nextPoStatus } from './ledger';
import { cardLots, cardTotals, isCard, isPoolCard, rejectPid, workProcs } from './rework';
import { autoFromReturn, buildRsRows, cardCheck, productLabel, rsCheck, validatePenanganan } from './rs';
import type { Ctx, FgRow, MovRow, ProdRow, QcRow, ReasonInput, ReworkStepRow, RsRow, RshRow, Snapshot } from './types';
import { act, byId, effectiveNow, isInt, num } from './util';
import { validateMovement, validateProduction, validateQC, type MovInput, type ProdInput, type QcInput } from './validate';

export interface Result { ok: boolean; id?: string; fgId?: string | null; errors: string[]; message?: string }
export interface AuditEntry { at: Date; action: string; record: string; reason: string; detail: string }
export interface ReworkStepInput {
  cardId: string; proc: string; round: number; operatorId: string;
  qtyOk: number; qtyRework: number; qtyScrap: number; qtySendBack: number;
  targetProc?: string; causeProc?: string; reason?: string; handling?: string;
  scrapReason?: string; scrapHandling?: string; size?: string; note?: string; tanggal?: string;
}
/** Tahap yang boleh menolak lagi (rework di dalam kartu). */
const INSPECTS: string[] = [P.TOPCOAT, P.QC1, P.ASSEMBLY, P.QC2];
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

  /** Pemeriksaan terima stok bersama. */
  submitCheck(d: CheckInput): Result {
    const ctx = this.ctxFor(d.tanggal); if (!ctx) return fail([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
    const plan = planCheck(this.S, d, ctx.now);
    if (!('row' in plan)) return fail(plan.errors);
    this.S.checks.push(plan.row);
    this.S.rs.push(...plan.rs);
    return { ok: true, id: plan.row.id, errors: [], message: `Tersimpan: ${plan.row.id}` };
  }

  private cancelCheck(id: string, reason: string): Result {
    const S = this.S;
    const row = S.checks.find((c) => c.id === id);
    if (!row || !act(row)) return fail([`riwayat ${id} tidak ditemukan atau sudah dibatalkan.`]);
    const cards = checkCards(S, id);
    const steps = S.rws.filter((s) => act(s) && cards.includes(s.cardId));
    if (steps.length) return fail([`Batalkan langkah rework-nya dulu (${steps.map((s) => s.id).join(', ')}).`]);
    const apply = (C: Snapshot) => {
      C.checks.forEach((c) => { if (c.id === id) c.status = 'VOID'; });
      const rs = C.rs.filter((r) => r.refId === id).map((r) => r.id);
      C.rsh.forEach((h) => { if (rs.includes(h.rsId)) h.status = 'VOID'; });
      C.rs.forEach((r) => { if (rs.includes(r.id)) r.status = 'VOID'; });
    };
    if (poolShortfall(S, cloneSnap(S), apply)) return fail(['Hasil lolos pemeriksaan ini sudah dipakai divisi berikutnya, tidak bisa dibatalkan.']);
    apply(S);
    this.audit.push({ at: this.clock(), action: 'CANCEL', record: id, reason, detail: 'Status AKTIF -> VOID' });
    return { ok: true, errors: [], message: `${id} dibatalkan.` };
  }

  /** Catat pengerjaan satu kartu rework di satu divisi; di titik tolakan, unit yang lolos kembali ke alur biasa. */
  submitReworkStep(d: ReworkStepInput): Result {
    const ctx = this.ctxFor(d.tanggal); if (!ctx) return fail([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
    const card = this.S.rs.find((r) => r.id === d.cardId && act(r) && isCard(r));
    if (!card) return fail(['Kartu rework tidak ditemukan atau sudah dibatalkan.']);
    const v = this.checkReworkStep(d, card, ctx); if (v.errors.length) return fail(v.errors);

    // Kartu stok bersama belum atas nama PO: tidak ada ledger, baris keluar, atau status PO.
    const S = this.S, pool = isPoolCard(card), before = pool ? [] : ledger(S, card.poId).errors;
    const tables: unknown[][] = [S.prod, S.mov, S.qc, S.fg, S.rs, S.rws];
    const mark = tables.map((t) => t.length);
    const id = fmt(ID_PREFIX.rws, maxSuffix(S.rws) + 1);
    const step: ReworkStepRow = {
      id, timestamp: ctx.now, status: 'AKTIF', cardId: card.id, proc: d.proc, round: d.round, operatorId: d.operatorId, productId: v.productId,
      qtyOk: d.qtyOk, qtyRework: d.qtyRework, qtyScrap: d.qtyScrap, qtySendBack: d.qtySendBack,
      targetProc: d.qtyRework || d.qtySendBack ? d.targetProc! : '', causeProc: d.qtyRework ? d.causeProc! : '',
      reason: d.qtyRework ? d.reason! : '', handling: d.qtyRework ? d.handling! : '', note: d.note || '',
    };
    S.rws.push(step);
    if (step.qtyScrap) {
      // Scrap saat diperiksa dibebankan ke divisi penyebab.
      const scrapAt = pool && d.proc === rejectPid(card.stage) ? card.causeProc! : d.proc;
      this.logRs({ stage: byId(S.processes, scrapAt)?.name ?? scrapAt, poId: card.poId, batchId: card.batchId, productId: v.productId || card.productId, refId: id, rework: 0, scrap: step.qtyScrap, note: d.note, operatorId: d.operatorId, reasons: { scrapReason: d.scrapReason, scrapHandling: d.scrapHandling } }, ctx);
    }
    if (step.qtyOk && !pool && d.proc === rejectPid(card.stage)) this.exitCard(card, step, ctx);
    const broken = pool ? [] : newErrors(before, ledger(S, card.poId).errors);
    if (broken.length) { tables.forEach((t, i) => { t.length = mark[i]!; }); return fail(broken); }
    this.refresh(card.poId);
    return { ok: true, id, errors: [], message: `Tersimpan: ${id}` };
  }

  private checkReworkStep(d: ReworkStepInput, card: RsRow, ctx: Ctx): { errors: string[]; productId: string } {
    const S = this.S, errs: string[] = [], qty = [d.qtyOk, d.qtyRework, d.qtyScrap, d.qtySendBack];
    const out = (productId = '') => ({ errors: errs, productId });
    if (qty.some((q) => !isInt(q) || q < 0)) { errs.push('Jumlah harus bilangan bulat, tidak boleh negatif.'); return out(); }
    const total = qty.reduce((a, b) => a + b, 0);
    const left = cardLots(S, card).find((l) => l.proc === d.proc && l.round === d.round)?.qty ?? 0;
    if (total <= 0) errs.push('Jumlah harus lebih dari 0.');
    else if (total > left) errs.push(`Jumlah melebihi sisa kartu di tahap ini (${left} pcs).`);
    const op = byId(S.operators, d.operatorId);
    if (!op) errs.push(`Operator_ID tidak valid: ${d.operatorId}`);
    else if (!op.active) errs.push(`Operator ${op.id} tidak aktif.`);
    else if (op.processId !== d.proc) errs.push(`Operator ${op.id} bertugas di ${op.processId}, bukan ${d.proc}.`);
    const pool = isPoolCard(card), checking = d.proc === rejectPid(card.stage);
    const po = byId(S.pos, card.poId);
    if (!pool && (!po || !(PO_OPEN as readonly string[]).includes(po.status))) errs.push(`PO ${card.poId} tidak menerima transaksi baru (harus Released/In Progress).`);
    const earlier = workProcs(d.proc).filter((w) => !pool || w < d.proc);
    if (d.qtyRework && d.qtySendBack) errs.push('Rework lagi dan kirim mundur disimpan terpisah.');
    else if (d.qtyRework) {
      if (pool && !checking) errs.push('Rework lagi hanya saat diperiksa ulang.');
      else if (!pool && !INSPECTS.includes(d.proc)) errs.push('Rework lagi hanya dari Topcoat, Assembly, QC 1, atau QC 2.');
      else if (!earlier.includes(d.causeProc ?? '') || !earlier.includes(d.targetProc ?? '')) errs.push('Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.');
      if (!d.reason) errs.push('Pilih alasan rework.');
      if (!d.handling) errs.push('Pilih cara penanganan rework.');
    } else if (d.qtySendBack && !(earlier.includes(d.targetProc ?? '') && d.targetProc! < d.proc)) {
      errs.push('Tujuan kirim mundur harus divisi sebelum tahap ini.');
    }
    if (d.qtyScrap) {
      if (!d.scrapReason) errs.push('Pilih alasan scrap.');
      if (!d.scrapHandling) errs.push('Pilih rencana penanganan scrap.');
    }
    let productId = '';
    if (d.proc === P.ASSEMBLY && d.qtyOk) {
      const p = byId(S.products, card.productId);
      productId = S.products.find((x) => x.active && p && x.name === p.name && x.variant === p.variant && x.color === p.color && x.size === d.size)?.id ?? '';
      if (!productId) errs.push('Pilih ukuran yang ada di Master Produk.');
    }
    if (jakartaDay(ctx.now) < jakartaDay(card.timestamp)) errs.push('Tanggal sebelum helm ditolak.');
    const dup = S.rws.find((r) => act(r) && Math.abs(ctx.now.getTime() - r.timestamp.getTime()) <= DUP_WINDOW_MIN * 60000 &&
      r.cardId === card.id && r.proc === d.proc && r.round === d.round && r.qtyOk === d.qtyOk && r.qtyRework === d.qtyRework &&
      r.qtyScrap === d.qtyScrap && r.qtySendBack === d.qtySendBack && r.note === (d.note || ''));
    if (dup && !errs.length) errs.push(`Transaksi duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir. Ubah Keterangan bila memang transaksi terpisah.`);
    return out(productId);
  }

  /** Unit yang lolos di titik tolakan menjadi baris QC/produksi biasa, ditandai `cardStepId`. */
  private exitCard(card: RsRow, step: ReworkStepRow, ctx: Ctx): void {
    const S = this.S, productId = cardTotals(S, card).productId, note = `Lolos rework ${card.id}`;
    const row = { timestamp: ctx.now, poId: card.poId, batchId: card.batchId, productId, operatorId: step.operatorId, note, status: 'AKTIF' as const, cardStepId: step.id };
    const stage = (['QC 1', 'QC 2'] as const).find((s) => rejectPid(s) === step.proc);
    if (stage) {
      const qc: QcRow = { ...row, id: fmt(ID_PREFIX.qc, maxSuffix(S.qc) + 1), stage, refId: step.id, qtyCheck: step.qtyOk, qtyPass: step.qtyOk, qtyRework: 0, qtyScrap: 0 };
      S.qc.push(qc);
      if (stage === 'QC 2') this.createFg(qc, qc, ctx);
      return;
    }
    const id = fmt(ID_PREFIX.prod, maxSuffix(S.prod) + 1);
    S.prod.push({ ...row, id, processId: step.proc, qtyInput: step.qtyOk, qtyOk: step.qtyOk, qtyRework: 0, qtyScrap: 0 });
    if (step.proc === QC_SOURCE_PROC['QC 2']) {
      S.mov.push({ id: fmt(ID_PREFIX.mov, maxSuffix(S.mov) + 1), timestamp: ctx.now, poId: card.poId, batchId: card.batchId, productId, fromProcess: P.ASSEMBLY, toProcess: P.QC2, type: 'NORMAL', qty: step.qtyOk, refId: id, operatorId: step.operatorId, note, status: 'AKTIF' });
    }
  }

  /** Batalkan transaksi (tanpa menghapus baris): alasan wajib, tidak boleh merusak konsistensi, riwayat ikut dibatalkan. */
  cancel(kind: 'prod' | 'mov' | 'qc' | 'ship' | 'rsh' | 'rwstep' | 'check', recordId: string, reason: string): Result {
    if (!reason || !String(reason).trim()) return fail(['alasan pembatalan wajib diisi.']);
    const S = this.S, at = this.clock();
    if (kind === 'rsh') {
      const h = S.rsh.find((x) => x.id === recordId);
      if (!h || h.status !== 'AKTIF') return fail([`riwayat ${recordId} tidak ditemukan atau sudah dibatalkan.`]);
      if (h.refMovementId) return fail([`riwayat ini otomatis dari perpindahan ${h.refMovementId}. Batalkan perpindahan itu.`]);
      h.status = 'VOID'; this.audit.push({ at, action: 'CANCEL', record: recordId, reason: String(reason).trim(), detail: `Status AKTIF -> VOID; RS=${h.rsId}` });
      return { ok: true, errors: [], message: `${recordId} dibatalkan.` };
    }
    if (kind === 'check') return this.cancelCheck(recordId, String(reason).trim());
    if (kind === 'rwstep') return this.cancelReworkStep(recordId, String(reason).trim());
    const rows = (kind === 'prod' ? S.prod : kind === 'mov' ? S.mov : kind === 'qc' ? S.qc : S.ship) as { id: string; status: string; poId: string }[];
    const t = rows.find((x) => x.id === recordId);
    if (!t) return fail([`ID ${recordId} tidak ditemukan.`]);
    if (t.status !== 'AKTIF') return fail([`${recordId} berstatus ${t.status} (sudah dibatalkan).`]);
    const exit = t as { cardStepId?: string; refId?: string };
    const exitStep = exit.cardStepId || (kind === 'mov' ? S.prod.find((r) => r.id === exit.refId && r.processId === P.ASSEMBLY)?.cardStepId : '');
    if (exitStep) return fail([`Batalkan lewat langkah rework ${exitStep}.`]);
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

  /** Batalkan langkah terakhir sebuah kartu beserta baris keluar, FG, perpindahan otomatis, dan scrap-nya. */
  private cancelReworkStep(stepId: string, reason: string): Result {
    const S = this.S;
    const step = S.rws.find((s) => s.id === stepId);
    if (!step || !act(step)) return fail([`riwayat ${stepId} tidak ditemukan atau sudah dibatalkan.`]);
    const later = S.rws.filter((s) => act(s) && s.cardId === step.cardId && maxSuffix([s]) > maxSuffix([step]));
    if (later.length) return fail([`Batalkan dulu langkah rework yang lebih baru (${later.map((s) => s.id).join(', ')}).`]);
    const card = byId(S.rs, step.cardId)!;
    const qcIds = S.qc.filter((q) => act(q) && q.cardStepId === stepId).map((q) => q.id);
    const prodIds = S.prod.filter((r) => act(r) && r.cardStepId === stepId).map((r) => r.id);
    const autoRefs = S.prod.filter((r) => prodIds.includes(r.id) && r.processId === P.ASSEMBLY).map((r) => r.id);
    const fgs = S.fg.filter((f) => act(f) && qcIds.includes(f.refQcId));
    for (const f of fgs) {
      const sp = S.ship.filter((s) => act(s) && s.fgId === f.id);
      if (sp.length) return fail([`lot Finished Goods ${f.id} sudah memiliki pengiriman (${sp.map((s) => s.id).join(', ')}). Batalkan pengirimannya terlebih dulu.`]);
    }
    const apply = (C: Snapshot) => {
      const off = <T extends { status: 'AKTIF' | 'VOID' }>(rows: T[], hit: (r: T) => boolean) => rows.forEach((r) => { if (hit(r)) r.status = 'VOID'; });
      off(C.rws, (r) => r.id === stepId);
      off(C.qc, (r) => qcIds.includes(r.id));
      off(C.prod, (r) => prodIds.includes(r.id));
      off(C.mov, (r) => autoRefs.includes(r.refId));
      off(C.fg, (r) => qcIds.includes(r.refQcId));
      const scrap = C.rs.filter((r) => r.refId === stepId).map((r) => r.id);
      off(C.rsh, (r) => scrap.includes(r.rsId));
      off(C.rs, (r) => scrap.includes(r.id));
    };
    if (isPoolCard(card)) {
      if (poolShortfall(S, cloneSnap(S), apply)) return fail(['Hasil lolos langkah ini sudah dipakai divisi berikutnya, tidak bisa dibatalkan.']);
    } else {
      const delta = ledgerDelta(S, apply, card.poId);
      if (delta.errors.length) return { ok: false, errors: delta.errors, message: `DITOLAK: pembatalan membuat data tidak konsisten. Batalkan transaksi turunan terlebih dulu.\n- ${delta.errors.join('\n- ')}` };
    }
    const rows = () => [...S.qc, ...S.prod, ...S.mov, ...S.fg, ...S.rs, ...S.rsh];
    const live = rows().filter(act);
    apply(S);
    const at = this.clock();
    this.audit.push({ at, action: 'CANCEL', record: stepId, reason, detail: `Status AKTIF -> VOID; Kartu=${card.id}; PO=${card.poId}` });
    live.filter((r) => !act(r)).forEach((r) => this.audit.push({ at, action: 'CANCEL', record: r.id, reason: `Otomatis: langkah rework ${stepId} dibatalkan`, detail: `Status AKTIF -> VOID; PO=${card.poId}` }));
    this.refresh(card.poId);
    return { ok: true, errors: [], message: `${stepId} dibatalkan.` };
  }

  ledgerOf(poId: string) { return ledger(this.S, poId); }
  snapshotCopy() { return cloneSnap(this.S); }
}
