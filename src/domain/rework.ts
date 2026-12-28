/**
 * Kartu rework: baris rework yang punya divisi penyebab. Posisinya tidak disimpan, melainkan dilipat
 * dari langkah-langkahnya (`rework_step`).
 */
import { P } from './config';
import type { RsRow, Snapshot } from './types';
import { act, sum } from './util';

export const ROUTE = [P.BUFFING, P.BASECOAT, P.DECAL, P.TOPCOAT, P.QC1, P.ASSEMBLY, P.QC2] as const;
const WORK: string[] = [P.BUFFING, P.BASECOAT, P.DECAL, P.TOPCOAT, P.ASSEMBLY];
const REJECT_AT: Record<string, string> = { Basecoat: P.BASECOAT, Decal: P.DECAL, 'QC 1': P.QC1, 'QC 2': P.QC2, Topcoat: P.TOPCOAT, Assembly: P.ASSEMBLY };

/** Proses tempat kartu selesai; "" bila tahap itu tidak boleh menolak untuk rework. */
export const rejectPid = (stage: string): string => REJECT_AT[stage] ?? '';
/** Divisi kerja yang sudah dilalui sampai `pid`: pilihan penyebab dan tujuan. */
export const workProcs = (pid: string): string[] => (pid ? WORK.filter((w) => w <= pid) : []);
export const isCard = (r: RsRow): boolean => r.kind === 'Rework' && !!r.causeProc;
/** Kartu stok bersama (dari pemeriksaan atau input sendiri): belum atas nama PO. */
export const isPoolCard = (r: RsRow): boolean => isCard(r) && r.poId === '';

export interface CardLot { cardId: string; proc: string; round: number; qty: number }
export interface CardTotals { open: number; exited: number; scrapped: number; productId: string }

function fold(S: Snapshot, card: RsRow) {
  const reject = rejectPid(card.stage);
  const lots = new Map<string, CardLot>();
  const add = (proc: string, round: number, qty: number) => {
    const key = `${proc}|${round}`;
    const lot = lots.get(key) ?? { cardId: card.id, proc, round, qty: 0 };
    lot.qty += qty;
    lots.set(key, lot);
  };
  const steps = S.rws.filter((s) => act(s) && s.cardId === card.id);
  let exited = 0, productId = card.productId;
  add(card.targetProc || card.causeProc!, 1, card.qty);
  for (const s of steps) {
    add(s.proc, s.round, -(s.qtyOk + s.qtyRework + s.qtyScrap + s.qtySendBack));
    if (s.qtyOk) {
      if (s.proc === reject) exited += s.qtyOk;
      else add(ROUTE[ROUTE.indexOf(s.proc as (typeof ROUTE)[number]) + 1]!, s.round, s.qtyOk);
    }
    if (s.qtyRework) add(s.targetProc, s.round + 1, s.qtyRework);
    if (s.qtySendBack) add(s.targetProc, s.round, s.qtySendBack);
    if (s.proc === P.ASSEMBLY && s.productId) productId = s.productId;
  }
  return { lots, exited, scrapped: sum(steps, (s) => s.qtyScrap), productId };
}

export const cardLots = (S: Snapshot, card: RsRow): CardLot[] =>
  [...fold(S, card).lots.values()]
    .filter((l) => l.qty > 0)
    .sort((a, b) => a.proc.localeCompare(b.proc) || a.round - b.round);

export function cardTotals(S: Snapshot, card: RsRow): CardTotals {
  const { exited, scrapped, productId } = fold(S, card);
  return { open: card.qty - exited - scrapped, exited, scrapped, productId };
}
