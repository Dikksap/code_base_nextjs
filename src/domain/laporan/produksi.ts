import { P } from "../config";
import { addDays, jakartaDay, weekday } from "../jadwal/tanggal";
import { ledger } from "../ledger";
import { poolHeld, poolOutput, poolRejects, poolStock } from "../pool";
import type { Snapshot } from "../types";
import { act, byId, sum } from "../util";

export interface Range { from?: string; to?: string }
export const inRange = (at: Date, r: Range) => {
  const d = jakartaDay(at);
  return (!r.from || d >= r.from) && (!r.to || d <= r.to);
};

export const METRIC_LABELS = ["Input Buffing", "OK Buffing", "OK Basecoat", "OK Decal", "OK Topcoat", "Pass QC 1", "OK Assembly", "Pass QC 2", "Rework"] as const;

/** Angka bagian 1-7 untuk transaksi yang lolos filter; urutan = METRIC_LABELS. */
function metrics(S: Snapshot, keep: (r: { poId: string; timestamp: Date }) => boolean): number[] {
  const prod = S.prod.filter((r) => act(r) && keep(r));
  const qc = S.qc.filter((r) => act(r) && keep(r));
  const ok = (pid: string) => sum(prod.filter((r) => r.processId === pid), (r) => r.qtyOk);
  const pass = (stage: string) => sum(qc.filter((r) => r.stage === stage), (r) => r.qtyPass);
  return [
    sum(prod.filter((r) => r.processId === P.BUFFING), (r) => r.qtyInput),
    ok(P.BUFFING), ok(P.BASECOAT), ok(P.DECAL), ok(P.TOPCOAT), pass("QC 1"), ok(P.ASSEMBLY), pass("QC 2"),
    sum(prod, (r) => r.qtyRework) + sum(qc, (r) => r.qtyRework),
  ];
}

export interface GroupRow { label: string; target: number | null; values: number[] }

/** Bagian 1-4: per PO, produk, varian, warna. */
export function byGroup(S: Snapshot, by: "po" | "name" | "variant" | "color", range: Range): GroupRow[] {
  const groups = new Map<string, Set<string>>();
  for (const po of S.pos) {
    if (po.status === "Draft" || po.status === "Cancelled") continue;
    const label = by === "po" ? po.id : byId(S.products, po.productId)?.[by] ?? "-";
    if (!groups.has(label)) groups.set(label, new Set());
    groups.get(label)!.add(po.id);
  }
  return [...groups].map(([label, ids]) => ({
    label,
    target: sum(S.pos.filter((p) => ids.has(p.id)), (p) => p.target),
    values: metrics(S, (r) => ids.has(r.poId) && inRange(r.timestamp, range)),
  }));
}

/** Bagian 5-7: harian (31), mingguan Senin-Minggu (12), bulanan (12); hanya periode yang berisi data. */
export function byPeriod(S: Snapshot, unit: "day" | "week" | "month", range: Range): GroupRow[] {
  const keyOf = (day: string) =>
    unit === "day" ? day : unit === "week" ? addDays(day, -((weekday(day) + 6) % 7)) : day.slice(0, 7);
  const keys = new Set<string>();
  for (const r of [...S.prod, ...S.qc]) if (act(r) && inRange(r.timestamp, range)) keys.add(keyOf(jakartaDay(r.timestamp)));
  const limit = unit === "day" ? 31 : 12;
  return [...keys].sort().slice(-limit).map((key) => ({
    label: key,
    target: null,
    values: metrics(S, (r) => inRange(r.timestamp, range) && keyOf(jakartaDay(r.timestamp)) === key),
  }));
}

export interface StageRow { stage: string; input: number; ok: number; rework: number; scrap: number; wip: number }

/** Bagian 8: per tahapan. Buffing/Basecoat/Decal memakai saldo stok bersama + saldo PO. */
export function byStage(S: Snapshot, range: Range): StageRow[] {
  const prod = S.prod.filter((r) => act(r) && inRange(r.timestamp, range));
  const qc = S.qc.filter((r) => act(r) && inRange(r.timestamp, range));
  const ledgers = S.pos.map((po) => ledger(S, po.id));
  const bal = (pid: string) => sum(ledgers, (l) => l.bal[pid] ?? 0);
  const pool = poolStock(S);
  const poolWip: Record<string, number> = {
    Buffing: pool.buf, Basecoat: sum(Object.values(pool.cat), (v) => v), Decal: sum(Object.values(pool.decal), (v) => v),
  };
  // Buffing/Basecoat/Decal dikerjakan sebagai stok bersama; catatan per PO di tahap itu hanya alokasinya.
  const pooled = (stage: "Buffing" | "Basecoat" | "Decal", pid: string): StageRow => {
    const rows = S.pool.filter((r) => act(r) && r.stage === stage && inRange(r.timestamp, range));
    const mine = <T extends { stage: string; timestamp: Date }>(list: T[]) => list.filter((x) => x.stage === stage && inRange(x.timestamp, range));
    const bad = mine(poolRejects(S));
    return {
      stage, input: sum(rows, (r) => r.qtyInput), ok: sum(mine(poolOutput(S)), (o) => o.qty),
      rework: sum(bad, (b) => b.rework), scrap: sum(bad, (b) => b.scrap), wip: bal(pid) + (poolWip[stage] ?? 0) + poolHeld(S, stage),
    };
  };
  const production = (stage: string, pid: string): StageRow => {
    const rows = prod.filter((r) => r.processId === pid);
    return {
      stage, input: sum(rows, (r) => r.qtyInput), ok: sum(rows, (r) => r.qtyOk),
      rework: sum(rows, (r) => r.qtyRework), scrap: sum(rows, (r) => r.qtyScrap), wip: bal(pid) + (poolWip[stage] ?? 0),
    };
  };
  const check = (stage: "QC 1" | "QC 2", pid: string): StageRow => {
    const rows = qc.filter((r) => r.stage === stage);
    return {
      stage, input: sum(rows, (r) => r.qtyCheck), ok: sum(rows, (r) => r.qtyPass),
      rework: sum(rows, (r) => r.qtyRework), scrap: sum(rows, (r) => r.qtyScrap), wip: bal(pid),
    };
  };
  return [
    pooled("Buffing", P.BUFFING), pooled("Basecoat", P.BASECOAT), pooled("Decal", P.DECAL),
    production("Topcoat", P.TOPCOAT), check("QC 1", P.QC1), production("Assembly", P.ASSEMBLY), check("QC 2", P.QC2),
    { stage: "Rework (area)", input: 0, ok: 0, rework: 0, scrap: 0, wip: bal(P.REWORK) },
  ];
}

export interface ReworkPoRow { poId: string; rework: number; scrap: number; moved: number; returned: number; open: number }

/** Bagian 9: rework dan scrap per PO. */
export function reworkByPo(S: Snapshot, range: Range): ReworkPoRow[] {
  return S.pos.map((po) => {
    const rows = [...S.prod, ...S.qc].filter((r) => act(r) && r.poId === po.id && inRange(r.timestamp, range));
    const mov = S.mov.filter((r) => act(r) && r.poId === po.id && inRange(r.timestamp, range));
    const moved = sum(mov.filter((m) => m.type === "REWORK"), (m) => m.qty);
    const returned = sum(mov.filter((m) => m.type === "RETURN"), (m) => m.qty);
    return { poId: po.id, rework: sum(rows, (r) => r.qtyRework), scrap: sum(rows, (r) => r.qtyScrap), moved, returned, open: moved - returned };
  });
}

