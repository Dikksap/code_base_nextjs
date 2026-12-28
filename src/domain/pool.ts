import { P, PO_OPEN } from './config';
import { cardTotals, isCard, isPoolCard, rejectPid } from './rework';
import type { PoolRow, PoolStage, ProductionOrder, Snapshot } from './types';
import { act, sum } from './util';

export interface PoolStock { buf: number; cat: Record<string, number>; decal: Record<string, number> }
export interface PoolLot { stage: PoolStage; key: string; baseCoat: string; qty: number; oldestAt: Date }
export interface PoolOutput { timestamp: Date; stage: PoolStage; key: string; qty: number }

/** Divisi yang memeriksa hasil tiap divisi stok bersama. */
export const CHECKER: Record<PoolStage, string> = { Buffing: P.BASECOAT, Basecoat: P.DECAL, Decal: P.TOPCOAT };

const made = (rows: PoolRow[]) => rows.filter((r): r is PoolRow & { stage: PoolStage } => act(r) && r.stage !== 'Topcoat');
/** Nama divisi pemeriksa: titik tolakan kartu stok bersama. */
export const CHECK_NAME: Record<PoolStage, string> = { Buffing: 'Basecoat', Basecoat: 'Decal', Decal: 'Topcoat' };

/** Input stok bersama asal kartu yang ditolak sendiri oleh pembuatnya (bukan dari pemeriksaan). */
const ownRow = (S: Snapshot, refId: string) => made(S.pool).find((r) => r.id === refId);
/** Asal sebuah kartu stok bersama: hasil siapa, cat dasar dan decal apa. */
const originOf = (S: Snapshot, card: { refId: string }) => S.checks.find((c) => c.id === card.refId) ?? ownRow(S, card.refId);
/** Di mana kartu ditolak, untuk layar: divisi pemeriksa, atau input divisi itu sendiri. */
export const poolRejectedAt = (S: Snapshot, card: { refId: string; stage: string }): string => {
  const own = ownRow(S, card.refId);
  return own ? `input ${own.stage}` : card.stage;
};
const poolCards = (S: Snapshot) => S.rs.filter((r) => act(r) && isPoolCard(r));

/**
 * Hasil stok bersama yang sudah boleh dipakai, per tanggal lolosnya: baris tanpa pemeriksaan (data lama),
 * pemeriksaan, dan unit kartu stok bersama yang lolos saat diperiksa ulang.
 */
export function poolOutput(S: Snapshot): PoolOutput[] {
  const out: PoolOutput[] = made(S.pool).filter((r) => !r.needsCheck).map((r) => ({ timestamp: r.timestamp, stage: r.stage, key: r.key, qty: r.qtyOk }));
  for (const c of S.checks.filter(act)) out.push({ timestamp: c.timestamp, stage: c.stage, key: c.key, qty: c.qtyPass });
  for (const card of poolCards(S)) {
    const origin = originOf(S, card);
    if (!origin) continue;
    for (const s of S.rws.filter((s) => act(s) && s.cardId === card.id && s.proc === rejectPid(card.stage))) {
      out.push({ timestamp: s.timestamp, stage: origin.stage, key: origin.key, qty: s.qtyOk });
    }
  }
  return out.filter((o) => o.qty > 0);
}

/** Hasil yang belum diperiksa per (tahap, kunci). Yang masuk lebih dulu dianggap diperiksa lebih dulu. */
export function poolWaiting(S: Snapshot): PoolLot[] {
  const groups = new Map<string, (PoolRow & { stage: PoolStage })[]>();
  for (const r of made(S.pool).filter((r) => r.needsCheck && r.qtyOk > 0)) {
    const id = `${r.stage}|${r.key}`;
    groups.set(id, [...(groups.get(id) ?? []), r]);
  }
  return [...groups.values()].flatMap((rows) => {
    const { stage, key, baseCoat } = rows[0]!;
    let checked = sum(S.checks.filter((c) => act(c) && c.stage === stage && c.key === key), (c) => c.qtyPass + c.qtyRework + c.qtyScrap);
    let qty = 0, oldestAt: Date | null = null;
    for (const r of [...rows].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())) {
      const left = r.qtyOk - Math.min(checked, r.qtyOk);
      checked -= r.qtyOk - left;
      if (left > 0) { qty += left; oldestAt ??= r.timestamp; }
    }
    return oldestAt ? [{ stage, key, baseCoat, qty, oldestAt }] : [];
  });
}

/** Unit yang ada tetapi belum boleh dipakai: menunggu diperiksa dan sedang di kartu rework stok bersama. */
export function poolHeld(S: Snapshot, stage?: PoolStage, key?: string): number {
  const hit = (x: { stage: string; key: string }) => (stage === undefined || x.stage === stage) && (key === undefined || x.key === key);
  const inCards = sum(poolCards(S), (card) => {
    const origin = originOf(S, card);
    return origin && hit(origin) ? cardTotals(S, card).open : 0;
  });
  return sum(poolWaiting(S).filter(hit), (l) => l.qty) + inCards;
}

/**
 * Saldo stok bersama yang boleh dipakai: buf = hasil Buffing yang belum dipakai Basecoat; cat[cat dasar] = hasil Basecoat
 * belum dipakai Decal; decal[kelompok decal] = hasil Decal belum dipakai Topcoat.
 */
export function poolStock(S: Snapshot): PoolStock {
  const rows = S.pool.filter(act), out = poolOutput(S);
  const passed = (stage: PoolStage, key?: string) => sum(out.filter((o) => o.stage === stage && (key === undefined || o.key === key)), (o) => o.qty);
  const used = (stage: string, pred?: (r: PoolRow) => boolean) => sum(rows.filter((r) => r.stage === stage && (!pred || pred(r))), (r) => r.qtyInput);
  const st: PoolStock = { buf: passed('Buffing') - used('Basecoat'), cat: {}, decal: {} };
  const cats = rows.flatMap((r) => (r.stage === 'Basecoat' ? [r.key] : r.stage === 'Decal' ? [r.baseCoat] : []));
  for (const k of cats) st.cat[k] ??= passed('Basecoat', k) - used('Decal', (x) => x.baseCoat === k);
  for (const r of rows) if (r.stage === 'Decal') st.decal[r.key] ??= passed('Decal', r.key) - used('Topcoat', (x) => x.key === r.key);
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

export interface PoolReject { timestamp: Date; stage: PoolStage; rework: number; scrap: number }
const STAGE_OF: Record<string, PoolStage> = { [P.BUFFING]: 'Buffing', [P.BASECOAT]: 'Basecoat', [P.DECAL]: 'Decal' };

/** Rework dan scrap stok bersama per divisi penyebab: scrap pengerjaan sendiri, pemeriksaan, dan langkah kartu. */
export function poolRejects(S: Snapshot): PoolReject[] {
  const out: PoolReject[] = made(S.pool).filter((r) => r.qtyScrap > 0).map((r) => ({ timestamp: r.timestamp, stage: r.stage, rework: 0, scrap: r.qtyScrap }));
  const cards = poolCards(S), cardIds = new Set(cards.map((c) => c.id));
  const steps = S.rws.filter((s) => act(s) && cardIds.has(s.cardId));
  const checkIds = new Set(S.checks.filter(act).map((c) => c.id));
  const sources = new Set([...checkIds, ...made(S.pool).map((r) => r.id)]);
  for (const c of cards) if (sources.has(c.refId)) out.push({ timestamp: c.timestamp, stage: STAGE_OF[c.causeProc!]!, rework: c.qty, scrap: 0 });
  for (const s of steps) if (s.qtyRework) out.push({ timestamp: s.timestamp, stage: STAGE_OF[s.causeProc]!, rework: s.qtyRework, scrap: 0 });
  const refs = new Set([...checkIds, ...steps.map((s) => s.id)]);
  for (const r of S.rs) if (act(r) && r.kind === 'Scrap' && r.poId === '' && refs.has(r.refId)) out.push({ timestamp: r.timestamp, stage: r.stage as PoolStage, rework: 0, scrap: r.qty });
  return out;
}

/** Asal kartu stok bersama: cat dasar, dan kelompok decal bila sudah ada. */
export function poolOrigin(S: Snapshot, card: { refId: string; stage: string }): string {
  const c = originOf(S, card);
  const parts = [c?.baseCoat ? `cat dasar ${c.baseCoat}` : '', c?.stage === 'Decal' ? `decal ${c.key}` : ''].filter(Boolean);
  return `Stok bersama · ${parts.join(' · ') || (c?.stage ?? card.stage)}`;
}
