import { P } from "../config";
import { ledger } from "../ledger";
import { poolHeld, poolOutput, poolRejects } from "../pool";
import type { PoolRow, PoolStage, Snapshot } from "../types";
import { act, sum } from "../util";

export const WIP_STAGES = [
  { label: "Buffing", pid: P.BUFFING }, { label: "Basecoat", pid: P.BASECOAT }, { label: "Decal", pid: P.DECAL },
  { label: "Topcoat", pid: P.TOPCOAT }, { label: "QC 1", pid: P.QC1 }, { label: "Assembly", pid: P.ASSEMBLY },
  { label: "QC 2", pid: P.QC2 },
] as const;

export interface WipRow {
  poId: string; batchId: string; productId: string; stages: number[]; reworkOpen: number; total: number;
  position: string; status: string; target: number; started: number; fg: number; diff: number; check: "OK" | "SELISIH";
}

export function wipByPo(S: Snapshot): WipRow[] {
  return S.pos.map((po) => {
    const L = ledger(S, po.id);
    const stages = WIP_STAGES.map((s) => L.bal[s.pid] ?? 0);
    const reworkOpen = L.bal[P.REWORK] ?? 0;
    const check = L.diff !== 0 || Math.min(...stages, reworkOpen) < 0 ? "SELISIH" : "OK";
    const last = stages.findLastIndex((v) => v > 0);
    const position = L.wip > 0 && last < 0 ? "Rework" : last >= 0 ? WIP_STAGES[last]!.label : L.fg > 0 ? "Finished Goods" : "Belum Mulai";
    const status = po.status === "Cancelled" ? "Cancelled" : po.status === "Draft" ? "Draft"
      : check !== "OK" ? "SELISIH" : L.wip === 0 && L.fg >= po.target ? "Selesai"
        : L.started === 0 ? "Belum Mulai" : reworkOpen > 0 ? "WIP - Ada Rework" : "WIP";
    return { poId: po.id, batchId: po.batchId, productId: po.productId, stages, reworkOpen, total: L.wip, position, status, target: po.target, started: L.started, fg: L.fg, diff: L.diff, check };
  });
}

/** `waiting` = sudah lolos dan siap dipakai; `held` = belum diperiksa atau sedang di-rework. */
export interface PoolLine { label: string; extra?: string; input: number; ok: number; scrap: number; out: number; waiting: number; held: number }

export function poolWipReport(S: Snapshot) {
  const live = S.pool.filter(act), passed = poolOutput(S), rejects = poolRejects(S);
  const at = (stage: string, key?: string) => live.filter((r) => r.stage === stage && (key === undefined || r.key === key));
  const line = (stage: PoolStage, label: string, key: string | undefined, own: PoolRow[], out: number, extra?: string): PoolLine => {
    const ok = sum(passed.filter((o) => o.stage === stage && (key === undefined || o.key === key)), (o) => o.qty);
    // Rincian per kunci hanya memuat scrap pengerjaan sendiri; total tahap memuat semua tolakan.
    const scrap = key === undefined ? sum(rejects.filter((r) => r.stage === stage), (r) => r.scrap) : sum(own, (r) => r.qtyScrap);
    return { label, extra, input: sum(own, (r) => r.qtyInput), ok, scrap, out, waiting: ok - out, held: poolHeld(S, stage, key) };
  };
  const inputOf = (list: PoolRow[]) => sum(list, (r) => r.qtyInput);
  const stages = [
    line("Buffing", "Buffing", undefined, at("Buffing"), inputOf(at("Basecoat"))),
    line("Basecoat", "Basecoat", undefined, at("Basecoat"), inputOf(at("Decal"))),
    line("Decal", "Decal", undefined, at("Decal"), inputOf(at("Topcoat"))),
  ];
  const keys = (list: (string | undefined)[]) => [...new Set(list)].filter((k): k is string => !!k);
  const baseCoats = keys([...at("Basecoat").map((r) => r.key), ...at("Decal").map((r) => r.baseCoat)])
    .map((k) => line("Basecoat", k, k, at("Basecoat", k), inputOf(at("Decal").filter((r) => r.baseCoat === k))));
  const decalGroups = keys([...at("Decal"), ...at("Topcoat")].map((r) => r.key))
    .map((k) => line("Decal", k, k, at("Decal", k), inputOf(at("Topcoat", k)), at("Decal", k)[0]?.baseCoat));
  const matches = (lines: PoolLine[], stage: PoolLine) => sum(lines, (l) => l.waiting) === stage.waiting;
  return {
    stages, baseCoats, decalGroups,
    total: sum(stages, (s) => s.waiting + s.held),
    check: matches(baseCoats, stages[1]!) && matches(decalGroups, stages[2]!) ? "OK" : "SELISIH",
  };
}

/** Status satu baris stok bersama: masih bisa dipakai, atau sudah keluar semua. */
export const poolStatus = (l: PoolLine) => (l.waiting > 0 ? "Ready" : l.waiting < 0 ? "SELISIH" : l.input > 0 ? "Habis (keluar semua)" : "Belum ada");

/**
 * Stok yang sudah keluar ke PO: tiap alokasi Topcoat mencatat riwayat ke PO dengan keterangan
 * "Alokasi dari stok bersama (ID stok)"; baris Decal (P03) dipakai sebagai acuan jumlah.
 */
export function poolOut(S: Snapshot) {
  const groups = new Map(S.pool.map((r) => [r.id, r.key]));
  return S.prod.filter((r) => act(r) && r.processId === P.DECAL).flatMap((r) => {
    const id = /Alokasi dari stok bersama \(([^)]+)\)/.exec(r.note)?.[1];
    return id ? [{ at: r.timestamp, decal: groups.get(id) ?? "", poId: r.poId, batchId: r.batchId, productId: r.productId, qty: r.qtyOk }] : [];
  }).reverse();
}
