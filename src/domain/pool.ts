import { PO_OPEN } from './config';
import { isCard } from './rework';
import type { PoolRow, ProductionOrder, Snapshot } from './types';
import { act, sum } from './util';

export interface PoolStock { buf: number; cat: Record<string, number>; decal: Record<string, number> }

/**
 * Saldo stok bersama: buf = hasil Buffing yang belum dipakai Basecoat; cat[cat dasar] = hasil Basecoat belum dipakai Decal;
 * decal[kelompok decal] = hasil Decal belum dipakai Topcoat.
 */
export function poolStock(rows: PoolRow[]): PoolStock {
  rows = rows.filter(act);
  const tot = (stage: string, f: 'qtyInput' | 'qtyOk', pred?: (r: PoolRow) => boolean) => sum(rows.filter((r) => r.stage === stage && (!pred || pred(r))), (r) => r[f]);
  const st: PoolStock = { buf: tot('Buffing', 'qtyOk') - tot('Basecoat', 'qtyInput'), cat: {}, decal: {} };
  rows.forEach((r) => {
    if (r.stage === 'Basecoat' && st.cat[r.key] === undefined) st.cat[r.key] = tot('Basecoat', 'qtyOk', (x) => x.key === r.key) - tot('Decal', 'qtyInput', (x) => x.baseCoat === r.key);
    if (r.stage === 'Decal' && st.decal[r.key] === undefined) st.decal[r.key] = tot('Decal', 'qtyOk', (x) => x.key === r.key) - tot('Topcoat', 'qtyInput', (x) => x.key === r.key);
  });
  rows.forEach((r) => { if (r.stage === 'Decal' && st.cat[r.baseCoat] === undefined) st.cat[r.baseCoat] = 0 - tot('Decal', 'qtyInput', (x) => x.baseCoat === r.baseCoat); });
  return st;
}
export function poolUnits(st: PoolStock): number {
  let t = st.buf; Object.values(st.cat).forEach((v) => { t += v; }); Object.values(st.decal).forEach((v) => { t += v; }); return t;
}

export const startedOf = (S: Snapshot, poId: string) => sum(S.prod.filter((r) => act(r) && r.poId === poId && r.processId === 'P01'), (r) => r.qtyInput);
/** Scrap selama rework (kartu), tidak tercatat di produksi maupun QC. */
const cardScrap = (S: Snapshot, poId: string) => {
  const cards = new Set(S.rs.filter((r) => act(r) && r.poId === poId && isCard(r)).map((r) => r.id));
  return sum(S.rws.filter((s) => act(s) && cards.has(s.cardId)), (s) => s.qtyScrap);
};
export const scrapOf = (S: Snapshot, poId: string) => cardScrap(S, poId) + sum(S.prod.filter((r) => act(r) && r.poId === poId), (r) => r.qtyScrap) + sum(S.qc.filter((r) => act(r) && r.poId === poId), (r) => r.qtyScrap);
/** Sisa yang boleh dimulai: target dikurangi yang sudah dimulai, ditambah scrap (unit yang dibuang boleh diganti). */
export const poRemain = (S: Snapshot, po: ProductionOrder) => Math.max(0, Number(po.target) - (startedOf(S, po.id) - scrapOf(S, po.id)));
/** Total sisa kebutuhan semua PO terbuka (opsional difilter), sebelum dikurangi stok bersama. */
export function openDemand(S: Snapshot, filter?: (p: ProductionOrder) => boolean): number {
  let t = 0; S.pos.forEach((p) => { if ((PO_OPEN as readonly string[]).includes(p.status) && (!filter || filter(p))) t += poRemain(S, p); }); return t;
}
