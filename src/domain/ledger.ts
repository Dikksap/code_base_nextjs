import { NEXT, P, QC_PROC, QC_SOURCE_PROC } from './config';
import { cardTotals, isCard, rejectPid } from './rework';
import type { Ledger, MovRow, ProdRow, QcRow, Snapshot } from './types';
import { act, byId, sum } from './util';

/**
 * Mesin ledger: menghitung saldo tiap tahap dan memverifikasi semua aturan kuantitas satu PO.
 * Fungsi murni (tanpa database). Hanya baris AKTIF yang dipakai.
 * Scrap keluar dari saldo tahap asal dan tidak lewat perpindahan; Rework harus dipindahkan ke area Rework lalu kembali ke QC 1.
 */
export function ledger(S: Snapshot, poId: string): Ledger {
  const errs: string[] = [];
  const po = byId(S.pos, poId);
  const prod = S.prod.filter((r) => act(r) && r.poId === poId);
  const mov = S.mov.filter((r) => act(r) && r.poId === poId);
  const qc = S.qc.filter((r) => act(r) && r.poId === poId);
  const fg = S.fg.filter((r) => act(r) && r.poId === poId);

  const scrapBy: Record<string, number> = {};
  let scrapTotal = 0;
  prod.forEach((r) => { const n = Number(r.qtyScrap) || 0; if (n) { scrapBy[r.processId] = (scrapBy[r.processId] || 0) + n; scrapTotal += n; } });
  qc.forEach((r) => { const n = Number(r.qtyScrap) || 0; const pid = QC_PROC[r.stage]; if (n && pid) { scrapBy[pid] = (scrapBy[pid] || 0) + n; scrapTotal += n; } });

  type Ref = { k: 'PROD' | 'QC' | 'MOV'; r: ProdRow | QcRow | MovRow };
  const idx: Record<string, Ref> = {};
  prod.forEach((r) => { idx[r.id] = { k: 'PROD', r }; });
  qc.forEach((r) => { idx[r.id] = { k: 'QC', r }; });
  mov.forEach((r) => { idx[r.id] = { k: 'MOV', r }; });

  // 1. Kapasitas per referensi untuk perpindahan
  const used: Record<string, number> = {};
  const capOf: Record<string, number> = {};
  mov.forEach((m) => {
    const key = `${m.refId}|${m.type}`;
    used[key] = (used[key] || 0) + Number(m.qty);
    const ref = idx[m.refId];
    if (!ref) { errs.push(`Referensi ${m.refId} (perpindahan ${m.id}) tidak ditemukan/tidak aktif.`); return; }
    let cap: number | undefined, okFrom: string | undefined, okTo: string | null | undefined;
    if (ref.k === 'PROD') {
      const r = ref.r as ProdRow; const src = r.processId; okFrom = src;
      if (m.type === 'NORMAL') { cap = r.qtyOk; okTo = NEXT[src]; }
      else if (m.type === 'REWORK') { cap = Number(r.qtyRework); okTo = P.REWORK; }
    } else if (ref.k === 'QC') {
      const r = ref.r as QcRow; okFrom = QC_PROC[r.stage];
      if (m.type === 'NORMAL') { cap = r.qtyPass; okTo = r.stage === 'QC 1' ? P.ASSEMBLY : null; }
      else if (m.type === 'REWORK') { cap = Number(r.qtyRework); okTo = P.REWORK; }
    } else {
      const rm = ref.r as MovRow;
      if (m.type === 'RETURN' && rm.type === 'REWORK') { cap = rm.qty; okFrom = rm.toProcess; okTo = P.QC1; }
    }
    if (cap === undefined || okTo === undefined || okTo === null) {
      errs.push(`Perpindahan ${m.id}: jenis/referensi tidak cocok (${m.type} dari ${m.refId}).`); return;
    }
    if (m.fromProcess !== okFrom || m.toProcess !== okTo) errs.push(`Perpindahan ${m.id}: alur ${m.fromProcess}->${m.toProcess} tidak sesuai referensi (seharusnya ${okFrom}->${okTo}).`);
    capOf[key] = cap;
  });
  Object.keys(used).forEach((key) => {
    if (capOf[key] !== undefined && used[key] > Number(capOf[key])) {
      const p = key.split('|'); errs.push(`Perpindahan ${p[1]} dari ${p[0]} melebihi sisa hasil: ${used[key]} > ${capOf[key]}.`);
    }
  });

  // 2. Saldo tahapan
  const recv: Record<string, number> = {}; const out: Record<string, number> = {};
  mov.forEach((m) => { recv[m.toProcess] = (recv[m.toProcess] || 0) + Number(m.qty); out[m.fromProcess] = (out[m.fromProcess] || 0) + Number(m.qty); });
  const g = (o: Record<string, number>, k: string) => o[k] || 0;
  const started = sum(prod.filter((r) => r.processId === P.BUFFING), (r) => r.qtyInput);
  const pass2 = sum(qc.filter((r) => r.stage === 'QC 2'), (r) => r.qtyPass);
  const bal: Record<string, number> = {};
  bal.P01 = started - g(out, 'P01');
  ['P02', 'P03', 'P04', 'P05', 'P06', 'P10'].forEach((s) => { bal[s] = g(recv, s) - g(out, s); });
  bal.P07 = g(recv, 'P07') - g(out, 'P07') - pass2;
  Object.keys(scrapBy).forEach((s) => { bal[s] = (bal[s] || 0) - scrapBy[s]; });
  // Kartu rework: unitnya pindah dari titik tolakan ke saldo rework sampai keluar lagi atau di-scrap.
  // Scrap kartu dicatat setelah pengurangan scrap di atas, karena tidak mengurangi saldo divisi.
  S.rs.filter((r) => act(r) && r.poId === poId && isCard(r)).forEach((card) => {
    const pid = rejectPid(card.stage), t = cardTotals(S, card);
    bal[pid] = (bal[pid] || 0) - card.qty + t.exited;
    bal[P.REWORK] += t.open;
    S.rws.filter((s) => act(s) && s.cardId === card.id && s.qtyScrap > 0).forEach((s) => {
      scrapBy[s.proc] = (scrapBy[s.proc] || 0) + s.qtyScrap;
      scrapTotal += s.qtyScrap;
    });
  });
  Object.keys(bal).forEach((s) => { if (bal[s] < 0) errs.push(`Saldo tahapan ${s} negatif (${bal[s]}): perpindahan/QC melebihi barang yang tersedia.`); });

  // 3. Antrean produksi: input <= barang yang diterima
  const inp: Record<string, number> = {};
  // Baris keluar rework (cardStepId) membawa unit yang sudah pernah dihitung sebagai input/diperiksa.
  prod.filter((r) => !r.cardStepId).forEach((r) => { inp[r.processId] = (inp[r.processId] || 0) + Number(r.qtyInput); });
  if (po && started - scrapTotal > Number(po.target)) errs.push(`Total input Buffing (${started}, dikurangi scrap ${scrapTotal}) melebihi Target_Produksi (${po.target}).`);
  ['P02', 'P03', 'P04', 'P06'].forEach((s) => {
    if (g(inp, s) > g(recv, s)) errs.push(`Input ${s} (${g(inp, s)}) melebihi barang yang sudah dipindahkan masuk (${g(recv, s)}).`);
  });

  // 4. QC: check <= barang tersedia dan <= sisa referensi
  const chk: Record<string, number> = { 'QC 1': 0, 'QC 2': 0 };
  const chkRef: Record<string, number> = {};
  qc.filter((q) => !q.cardStepId).forEach((q) => {
    chk[q.stage] = (chk[q.stage] || 0) + Number(q.qtyCheck);
    const key = `${q.stage}|${q.refId}`; chkRef[key] = (chkRef[key] || 0) + Number(q.qtyCheck);
    const ref = idx[q.refId]; let cap: number;
    if (!ref) { errs.push(`Referensi ${q.refId} (QC ${q.id}) tidak ditemukan/tidak aktif.`); return; }
    if (ref.k === 'PROD') {
      const r = ref.r as ProdRow;
      if (r.processId !== QC_SOURCE_PROC[q.stage]) { errs.push(`${q.stage} ${q.id} hanya boleh memeriksa hasil ${QC_SOURCE_PROC[q.stage]}, bukan ${r.processId}.`); return; }
      cap = r.qtyOk;
    } else if (ref.k === 'MOV' && q.stage === 'QC 1' && (ref.r as MovRow).type === 'RETURN' && (ref.r as MovRow).toProcess === 'P05') cap = (ref.r as MovRow).qty;
    else { errs.push(`${q.stage} ${q.id}: referensi ${q.refId} tidak boleh diperiksa di tahap ini.`); return; }
    capOf[`QC|${key}`] = cap;
  });
  Object.keys(chkRef).forEach((key) => {
    const cap = capOf[`QC|${key}`];
    if (cap !== undefined && chkRef[key] > Number(cap)) errs.push(`Qty_Check ${key.replace('|', ' dari ')} melebihi sisa hasil: ${chkRef[key]} > ${cap}.`);
  });
  if (chk['QC 1'] > g(recv, 'P05')) errs.push(`Qty_Check QC 1 (${chk['QC 1']}) melebihi barang yang tersedia di QC 1 (${g(recv, 'P05')}).`);
  if (chk['QC 2'] > g(recv, 'P07')) errs.push(`Qty_Check QC 2 (${chk['QC 2']}) melebihi barang yang tersedia di QC 2 (${g(recv, 'P07')}).`);

  // 5. Finished Goods
  const fgBy: Record<string, number> = {};
  fg.forEach((f) => {
    fgBy[f.refQcId] = (fgBy[f.refQcId] || 0) + Number(f.qtyFg);
    const q = idx[f.refQcId];
    if (!q || q.k !== 'QC' || (q.r as QcRow).stage !== 'QC 2') errs.push(`FG ${f.id} harus merujuk transaksi QC 2 yang aktif.`);
  });
  Object.keys(fgBy).forEach((id) => {
    const q = idx[id];
    if (q && q.k === 'QC' && fgBy[id] > Number((q.r as QcRow).qtyPass)) errs.push(`Finished Goods dari ${id} melebihi Qty_Pass (${fgBy[id]} > ${(q.r as QcRow).qtyPass}).`);
  });
  const fgTotal = sum(fg, (f) => f.qtyFg);

  // 6. Pengiriman parsial dari lot FG
  const ship = S.ship.filter((r) => act(r) && r.poId === poId);
  const shBy: Record<string, number> = {};
  ship.forEach((s) => {
    shBy[s.fgId] = (shBy[s.fgId] || 0) + Number(s.qty);
    if (!(Number(s.qty) > 0)) errs.push(`Pengiriman ${s.id} harus berjumlah lebih dari 0.`);
    if (!byId(fg, s.fgId)) errs.push(`Pengiriman ${s.id} merujuk lot FG ${s.fgId} yang tidak aktif atau bukan milik PO ini.`);
  });
  Object.keys(shBy).forEach((id) => { const f = byId(fg, id); if (f && shBy[id] > Number(f.qtyFg)) errs.push(`Pengiriman dari lot ${id} melebihi Qty_FG (${shBy[id]} > ${f.qtyFg}).`); });
  const shipped = sum(ship, (s) => s.qty);

  let wip = 0; Object.keys(bal).forEach((s) => { wip += bal[s]; });
  return { errors: errs, bal, started, fg: fgTotal, shipped, pass2, wip, scrap: scrapTotal, scrapBy, diff: started - fgTotal - wip - scrapTotal, used, capOf, chkRef, idx, recv };
}

export function newErrors(before: string[], after: string[]): string[] {
  const seen = new Set(before);
  return after.filter((e) => !seen.has(e));
}

/** Salinan dangkal snapshot (baris disalin) supaya mutasi uji-coba tidak mengubah data asli. */
export function cloneSnap(S: Snapshot): Snapshot {
  const c = <T extends object>(a: T[]) => a.map((r) => ({ ...r }));
  return { ...S, pos: c(S.pos), prod: c(S.prod), mov: c(S.mov), qc: c(S.qc), fg: c(S.fg), ship: c(S.ship), rs: c(S.rs), rsh: c(S.rsh), pool: c(S.pool), rws: c(S.rws), checks: c(S.checks) };
}

/** Dampak penambahan/perubahan: error baru milik PO terkait. */
export function ledgerDelta(S: Snapshot, mutate: (C: Snapshot) => void, poId: string) {
  const before = ledger(S, poId).errors;
  const C = cloneSnap(S); mutate(C);
  const L = ledger(C, poId);
  return { errors: newErrors(before, L.errors), ledger: L };
}

/** Status PO otomatis: Released -> In Progress -> Completed (FG >= target dan WIP 0). */
export function nextPoStatus(S: Snapshot, poId: string): string | null {
  const po = byId(S.pos, poId); if (!po) return null;
  const L = ledger(S, poId); const cur = po.status; let next: string = cur;
  if (cur === 'Released' && L.started > 0) next = 'In Progress';
  if ((cur === 'Released' || cur === 'In Progress') && L.fg >= Number(po.target) && L.wip === 0) next = 'Completed';
  if (cur === 'Completed' && !(L.fg >= Number(po.target) && L.wip === 0)) next = 'In Progress';
  return next;
}
