import { P } from "../config";
import { STAGES, type PerStage, zeroStages } from "../jadwal/realisasi";
import { jakartaDay } from "../jadwal/tanggal";
import { ledger } from "../ledger";
import { poolHeld, poolOutput, poolRejects, poolStock } from "../pool";
import { colorLabel } from "../rs";
import type { Snapshot } from "../types";
import { act, byId, sum } from "../util";
import { inRange, reworkByPo, type Range } from "./produksi";
import { wipByPo } from "./wip";

/**
 * Data monitoring hasil produksi: seluruh angka hanya dari baris AKTIF pada periode/filter.
 * Buffing/Basecoat/Decal dihitung dari stok bersama (belum terikat PO), Topcoat/Assembly dari
 * produksi per PO, QC 1/QC 2 dari pemeriksaan, Finished Goods dari lot FG.
 */

export interface MonitoringFilter extends Range { po?: string }

const poMatch = (f: MonitoringFilter, poId: string) => !f.po || f.po === poId;

const EARLY = [P.BUFFING, P.BASECOAT, P.DECAL] as const;
const isAllocation = (note: string) => note.startsWith("Alokasi dari stok bersama");

const prodRows = (S: Snapshot, f: MonitoringFilter) =>
  S.prod.filter((r) => act(r) && poMatch(f, r.poId) && inRange(r.timestamp, f) && !(EARLY as readonly string[]).includes(r.processId));

const qcRows = (S: Snapshot, f: MonitoringFilter) =>
  S.qc.filter((r) => act(r) && poMatch(f, r.poId) && inRange(r.timestamp, f));

const fgRows = (S: Snapshot, f: MonitoringFilter) =>
  S.fg.filter((r) => act(r) && poMatch(f, r.poId) && inRange(r.timestamp, f));

/** Stok bersama belum atas nama PO, jadi tidak bisa difilter per PO. */
const poolRows = (S: Snapshot, f: MonitoringFilter) =>
  f.po ? [] : S.pool.filter((r) => act(r) && inRange(r.timestamp, f) && r.stage !== "Topcoat");

const stageNameOf = (pid: string): string => STAGES.find((s) => s.pid === pid)?.name ?? pid;

export interface StageResult {
  stage: string; input: number; ok: number; rework: number; scrap: number; wip: number; yield: number;
}

export function monitoringStages(S: Snapshot, f: MonitoringFilter): StageResult[] {
  const prod = prodRows(S, f);
  const qc = qcRows(S, f);
  const pool = poolRows(S, f);
  const ledgers = (f.po ? S.pos.filter((po) => po.id === f.po) : S.pos).map((po) => ledger(S, po.id));
  const bal = (pid: string) => sum(ledgers, (l) => l.bal[pid] ?? 0);
  const stock = f.po ? null : poolStock(S);
  const poolWip: Record<string, number> = {
    Buffing: stock?.buf ?? 0,
    Basecoat: stock ? sum(Object.values(stock.cat), (v) => v) : 0,
    Decal: stock ? sum(Object.values(stock.decal), (v) => v) : 0,
  };
  const row = (stage: string, input: number, ok: number, rework: number, scrap: number, wip: number): StageResult => ({
    stage, input, ok, rework, scrap, wip, yield: input ? ok / input : 0,
  });
  const pooled = (stage: "Buffing" | "Basecoat" | "Decal", pid: string) => {
    const rows = pool.filter((r) => r.stage === stage);
    const mine = <T extends { stage: string; timestamp: Date }>(list: T[]) => (f.po ? [] : list.filter((x) => x.stage === stage && inRange(x.timestamp, f)));
    const bad = mine(poolRejects(S));
    return row(
      stage, sum(rows, (r) => r.qtyInput), sum(mine(poolOutput(S)), (o) => o.qty), sum(bad, (b) => b.rework), sum(bad, (b) => b.scrap),
      bal(pid) + (poolWip[stage] ?? 0) + (f.po ? 0 : poolHeld(S, stage)),
    );
  };
  const production = (stage: string, pid: string) => {
    const rows = prod.filter((r) => r.processId === pid);
    return row(
      stage, sum(rows, (r) => r.qtyInput), sum(rows, (r) => r.qtyOk),
      sum(rows, (r) => r.qtyRework), sum(rows, (r) => r.qtyScrap), bal(pid),
    );
  };
  const check = (stage: "QC 1" | "QC 2", pid: string) => {
    const rows = qc.filter((r) => r.stage === stage);
    return row(
      stage, sum(rows, (r) => r.qtyCheck), sum(rows, (r) => r.qtyPass),
      sum(rows, (r) => r.qtyRework), sum(rows, (r) => r.qtyScrap), bal(pid),
    );
  };
  return [
    pooled("Buffing", P.BUFFING),
    pooled("Basecoat", P.BASECOAT),
    pooled("Decal", P.DECAL),
    production("Topcoat", P.TOPCOAT),
    check("QC 1", P.QC1),
    production("Assembly", P.ASSEMBLY),
    check("QC 2", P.QC2),
  ];
}

export interface MonitoringTotals {
  input: number; ok: number; rework: number; scrap: number; fg: number; yield: number; reworkOpen: number;
}

export function monitoringTotals(S: Snapshot, f: MonitoringFilter, stages = monitoringStages(S, f)): MonitoringTotals {
  const input = sum(stages, (s) => s.input);
  const ok = sum(stages, (s) => s.ok);
  const ledgers = (f.po ? S.pos.filter((po) => po.id === f.po) : S.pos).map((po) => ledger(S, po.id));
  return {
    input, ok,
    rework: sum(stages, (s) => s.rework),
    scrap: sum(stages, (s) => s.scrap),
    fg: sum(fgRows(S, f), (r) => r.qtyFg),
    yield: input ? ok / input : 0,
    reworkOpen: sum(ledgers, (l) => l.bal[P.REWORK] ?? 0),
  };
}

export interface MonitoringDay {
  day: string; input: number; ok: number; rework: number; scrap: number; fg: number; okByStage: PerStage;
}

export function monitoringDaily(S: Snapshot, f: MonitoringFilter): MonitoringDay[] {
  const days = new Map<string, MonitoringDay>();
  const at = (timestamp: Date) => {
    const day = jakartaDay(timestamp);
    let row = days.get(day);
    if (!row) days.set(day, (row = { day, input: 0, ok: 0, rework: 0, scrap: 0, fg: 0, okByStage: zeroStages() }));
    return row;
  };
  for (const r of poolRows(S, f)) {
    if (r.stage === "Topcoat") continue;
    const row = at(r.timestamp);
    row.input += Number(r.qtyInput) || 0;
    row.ok += Number(r.qtyOk) || 0;
    row.scrap += Number(r.qtyScrap) || 0;
    row.okByStage[r.stage] += Number(r.qtyOk) || 0;
  }
  for (const r of prodRows(S, f)) {
    if (r.processId !== P.TOPCOAT && r.processId !== P.ASSEMBLY) continue;
    const stage = r.processId === P.TOPCOAT ? "Topcoat" : "Assembly";
    const row = at(r.timestamp);
    row.input += Number(r.qtyInput) || 0;
    row.ok += Number(r.qtyOk) || 0;
    row.rework += Number(r.qtyRework) || 0;
    row.scrap += Number(r.qtyScrap) || 0;
    row.okByStage[stage] += Number(r.qtyOk) || 0;
  }
  for (const r of qcRows(S, f)) {
    const row = at(r.timestamp);
    row.input += Number(r.qtyCheck) || 0;
    row.ok += Number(r.qtyPass) || 0;
    row.rework += Number(r.qtyRework) || 0;
    row.scrap += Number(r.qtyScrap) || 0;
    row.okByStage[r.stage] += Number(r.qtyPass) || 0;
  }
  for (const r of fgRows(S, f)) at(r.timestamp).fg += Number(r.qtyFg) || 0;
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export interface MonitoringOrder {
  poId: string; batchId: string; productId: string; product: string; target: number;
  fgTotal: number; achievement: number; fgPeriod: number; reworkPeriod: number; scrapPeriod: number;
  wip: number; status: string;
}

export function monitoringOrders(S: Snapshot, f: MonitoringFilter): MonitoringOrder[] {
  const status = new Map(wipByPo(S).map((r) => [r.poId, r.status]));
  const rw = new Map(reworkByPo(S, f).map((r) => [r.poId, r]));
  return S.pos
    .filter((po) => po.status !== "Draft" && po.status !== "Cancelled" && poMatch(f, po.id))
    .map((po) => {
      const L = ledger(S, po.id);
      return {
        poId: po.id, batchId: po.batchId, productId: po.productId, product: colorLabel(S, po.productId),
        target: po.target, fgTotal: L.fg, achievement: po.target ? L.fg / po.target : 0,
        fgPeriod: sum(fgRows(S, { ...f, po: po.id }), (r) => r.qtyFg),
        reworkPeriod: rw.get(po.id)?.rework ?? 0,
        scrapPeriod: rw.get(po.id)?.scrap ?? 0,
        wip: L.wip, status: status.get(po.id) ?? po.status,
      };
    });
}

export type MonitoringEventKind = "Produksi" | "QC" | "Stok bersama" | "Finished Goods";

export interface MonitoringEvent {
  id: string; at: Date; kind: MonitoringEventKind; poId: string; product: string; stage: string;
  input: number | null; ok: number | null; rework: number | null; scrap: number | null;
  operator: string; note: string;
}

export function monitoringRecent(S: Snapshot, f: MonitoringFilter, limit = 100): MonitoringEvent[] {
  const operator = (id: string) => (id ? byId(S.operators, id)?.name ?? id : "-");
  const events: MonitoringEvent[] = [];
  for (const r of S.prod.filter((x) => act(x) && poMatch(f, x.poId) && inRange(x.timestamp, f))) {
    if ((EARLY as readonly string[]).includes(r.processId) && isAllocation(r.note)) continue;
    events.push({
      id: r.id, at: r.timestamp, kind: "Produksi", poId: r.poId, product: colorLabel(S, r.productId),
      stage: stageNameOf(r.processId), input: r.qtyInput, ok: r.qtyOk, rework: r.qtyRework, scrap: r.qtyScrap,
      operator: operator(r.operatorId), note: r.note,
    });
  }
  for (const r of qcRows(S, f)) {
    events.push({
      id: r.id, at: r.timestamp, kind: "QC", poId: r.poId, product: colorLabel(S, r.productId),
      stage: r.stage, input: r.qtyCheck, ok: r.qtyPass, rework: r.qtyRework, scrap: r.qtyScrap,
      operator: operator(r.operatorId), note: r.note,
    });
  }
  for (const r of poolRows(S, f)) {
    const product = [r.key, r.baseCoat].filter(Boolean).join(" · ") || "-";
    events.push({
      id: r.id, at: r.timestamp, kind: "Stok bersama", poId: "", product, stage: r.stage,
      input: r.qtyInput, ok: r.qtyOk, rework: null, scrap: r.qtyScrap, operator: operator(r.operatorId), note: r.note,
    });
  }
  for (const r of fgRows(S, f)) {
    events.push({
      id: r.id, at: r.timestamp, kind: "Finished Goods", poId: r.poId, product: r.label || colorLabel(S, r.productId),
      stage: "QC 2", input: null, ok: r.qtyFg, rework: null, scrap: null, operator: "-", note: r.note,
    });
  }
  return events.sort((a, b) => b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id)).slice(0, limit);
}
