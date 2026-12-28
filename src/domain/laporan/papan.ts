/** Papan posisi: di divisi mana batok sekarang menunggu, siap, atau harus di-rework. */
import { P } from "../config";
import { jakartaDay } from "../jadwal/tanggal";
import { ledger } from "../ledger";
import { poolOrigin, poolOutput, poolRejectedAt, poolRejects, poolStock, poolWaiting } from "../pool";
import { cardLots, isCard, isPoolCard, rejectPid } from "../rework";
import { colorLabel } from "../rs";
import type { PoolStage, Snapshot } from "../types";
import { act, sum } from "../util";

export interface BoardCard { id: string; origin: string; rejectStage: string; causeProc: string; handling: string; qty: number; since: Date }
/** `null` = kolom itu tidak berlaku untuk divisinya. */
export interface BoardRow {
  pid: string; name: string; waitingCheck: number | null; ready: number | null; rework: number;
  oldestAt: Date | null; scrapToday: number; cards: BoardCard[];
}

const NAMES: Record<string, string> = { P01: "Buffing", P02: "Basecoat", P03: "Decal", P04: "Topcoat", P05: "QC 1", P06: "Assembly", P07: "QC 2" };

const oldest = (dates: (Date | null | undefined)[]): Date | null =>
  dates.reduce<Date | null>((min, d) => (d && (!min || d < min) ? d : min), null);

/** Tanggal masuk tertua dari stok lolos yang belum dipakai (yang masuk dulu dipakai dulu). */
function oldestReady(S: Snapshot, stage: PoolStage): Date | null {
  const next = { Buffing: "Basecoat", Basecoat: "Decal", Decal: "Topcoat" }[stage];
  const keys = [...new Set(poolOutput(S).filter((o) => o.stage === stage).map((o) => o.key))];
  return oldest(keys.map((key) => {
    let used = sum(
      S.pool.filter((r) => act(r) && r.stage === next && (stage === "Buffing" || (stage === "Basecoat" ? r.baseCoat : r.key) === key)),
      (r) => r.qtyInput,
    );
    for (const o of poolOutput(S).filter((o) => o.stage === stage && o.key === key).sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())) {
      if (o.qty > used) return o.timestamp;
      used -= o.qty;
    }
    return null;
  }));
}

export function posisiBoard(S: Snapshot, today: string): BoardRow[] {
  const ledgers = S.pos.map((po) => ledger(S, po.id));
  const bal = (pid: string) => sum(ledgers, (l) => l.bal[pid] ?? 0);
  // Lolos QC 1 yang belum dipindahkan ke Assembly.
  const assemblyReady = sum(ledgers, (l) =>
    sum(Object.entries(l.idx), ([id, e]) =>
      e.k === "QC" && "stage" in e.r && e.r.stage === "QC 1" ? e.r.qtyPass - (l.used[`${id}|NORMAL`] ?? 0) : 0));

  // Umur tahap PO: baris sumber tertua yang masih punya sisa di divisi itu.
  const prodAge = (from: string, qcStage: string) => oldest(ledgers.flatMap((l) =>
    Object.entries(l.idx).map(([id, e]) =>
      e.k === "PROD" && "processId" in e.r && e.r.processId === from && !e.r.cardStepId && e.r.qtyOk > (l.chkRef[`${qcStage}|${id}`] ?? 0) ? e.r.timestamp : null)));
  const assemblyAge = oldest(ledgers.flatMap((l) =>
    Object.entries(l.idx).map(([id, e]) =>
      e.k === "QC" && "stage" in e.r && e.r.stage === "QC 1" && e.r.qtyPass > (l.used[`${id}|NORMAL`] ?? 0) ? e.r.timestamp : null)));
  const poAge: Record<string, Date | null> = { [P.QC1]: prodAge(P.TOPCOAT, "QC 1"), [P.ASSEMBLY]: assemblyAge, [P.QC2]: prodAge(P.ASSEMBLY, "QC 2") };

  const lots = S.rs.filter((r) => act(r) && isCard(r)).flatMap((card) =>
    cardLots(S, card).map((l) => {
      return {
        checking: isPoolCard(card) && l.proc === rejectPid(card.stage),
        pid: l.proc,
        card: {
          id: card.id, rejectStage: isPoolCard(card) ? poolRejectedAt(S, card) : card.stage, causeProc: NAMES[card.causeProc!] ?? card.causeProc!, handling: card.handling, qty: l.qty, since: card.timestamp,
          origin: isPoolCard(card) ? poolOrigin(S, card) : `${card.poId} · ${colorLabel(S, card.productId)}`,
        },
      };
    }));

  const waiting = poolWaiting(S), stock = poolStock(S), rejects = poolRejects(S);
  const total = (values: Record<string, number>) => sum(Object.values(values), (v) => v);
  // Stok bersama yang ditangani tiap divisi: `from` diperiksa di sini, `own` sudah lolos dan siap dikerjakan.
  const pooled: Record<string, { from: PoolStage; ready: number }> = {
    [P.BASECOAT]: { from: "Buffing", ready: stock.buf },
    [P.DECAL]: { from: "Basecoat", ready: total(stock.cat) },
    [P.TOPCOAT]: { from: "Decal", ready: total(stock.decal) },
  };

  const onDay = (at: Date) => jakartaDay(at) === today;
  const stepIds = new Set(S.rws.filter(act).map((s) => s.id));
  const scrap = (pid: string): number => {
    const name = NAMES[pid]!;
    const shared = sum(rejects.filter((r) => r.stage === name && onDay(r.timestamp)), (r) => r.scrap);
    const made = sum(S.prod.filter((r) => act(r) && r.processId === pid && onDay(r.timestamp)), (r) => r.qtyScrap);
    const checked = sum(S.qc.filter((r) => act(r) && r.stage === name && onDay(r.timestamp)), (r) => r.qtyScrap);
    // Scrap saat rework kartu PO tidak ada di produksi maupun QC.
    const inCards = sum(S.rs.filter((r) => act(r) && r.kind === "Scrap" && r.poId !== "" && stepIds.has(r.refId) && r.stage === name && onDay(r.timestamp)), (r) => r.qty);
    return shared + made + checked + inCards;
  };

  return Object.entries(NAMES).map(([pid, name]) => {
    const mine = lots.filter((l) => l.pid === pid);
    const pool = pooled[pid];
    const checking = sum(mine.filter((l) => l.checking), (l) => l.card.qty);
    const held = pool ? waiting.filter((l) => l.stage === pool.from) : [];
    const waitingCheck = pool ? sum(held, (l) => l.qty) + checking
      : pid === P.QC1 ? bal(P.TOPCOAT) + bal(P.QC1) - assemblyReady
      : pid === P.QC2 ? bal(P.ASSEMBLY) + bal(P.QC2)
      : null;
    const ready = pool ? pool.ready : pid === P.ASSEMBLY ? assemblyReady : null;
    return {
      pid, name, waitingCheck, ready,
      rework: sum(mine.filter((l) => !l.checking), (l) => l.card.qty),
      oldestAt: oldest([...held.map((l) => l.oldestAt), pool ? oldestReady(S, pool.from) : null, ...mine.map((l) => l.card.since), poAge[pid]]),
      scrapToday: scrap(pid),
      cards: mine.map((l) => l.card),
    };
  });
}
