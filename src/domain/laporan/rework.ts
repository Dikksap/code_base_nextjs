import { rsStatus } from "../rs";
import type { RsRow, Snapshot } from "../types";
import { act, sum } from "../util";
import { inRange, type Range } from "./produksi";

export interface Share { label: string; units: number; pct: number }
const pareto = (rows: RsRow[], key: (r: RsRow) => string): Share[] => {
  const total = sum(rows, (r) => r.qty);
  const by = new Map<string, number>();
  for (const r of rows) by.set(key(r), (by.get(key(r)) ?? 0) + r.qty);
  return [...by].sort((a, b) => b[1] - a[1]).map(([label, units]) => ({ label, units, pct: total ? units / total : 0 }));
};

export function reworkScrapReport(S: Snapshot, range: Range) {
  const rows = S.rs.filter((r) => act(r) && inRange(r.timestamp, range));
  const rework = rows.filter((r) => r.kind === "Rework");
  const scrap = rows.filter((r) => r.kind === "Scrap");
  const open = rows.map((row) => ({ row, ...rsStatus(S, row) })).filter((x) => x.left > 0);
  const stages = ["Buffing", "Basecoat", "Decal", "Topcoat", "QC 1", "Assembly", "QC 2"];
  const stageName = (s: string) => S.processes.find((p) => p.id === s)?.name ?? s;
  return {
    totals: {
      rework: sum(rework, (r) => r.qty),
      scrap: sum(scrap, (r) => r.qty),
      reworkOpen: sum(open.filter((x) => x.row.kind === "Rework"), (x) => x.left),
      scrapOpen: sum(open.filter((x) => x.row.kind === "Scrap"), (x) => x.left),
    },
    perStage: stages.map((stage) => ({
      stage,
      rework: sum(rework.filter((r) => stageName(r.stage) === stage), (r) => r.qty),
      scrap: sum(scrap.filter((r) => stageName(r.stage) === stage), (r) => r.qty),
    })),
    reworkReasons: pareto(rework, (r) => r.reason),
    reworkHandling: pareto(rework, (r) => r.handling),
    scrapReasons: pareto(scrap, (r) => r.reason),
    scrapHandling: pareto(scrap, (r) => r.handling),
    open,
  };
}
