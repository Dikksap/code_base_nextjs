/** Angka tab DASHBOARD (dan KALKULASI) pada sheet, dihitung dari baris AKTIF. */
import { P } from "../config";
import type { Capacity } from "../jadwal/kapasitas";
import { dailyRows, demand, STAGES, stageStatus, type DayRow } from "../jadwal/realisasi";
import { addDays, jakartaDay } from "../jadwal/tanggal";
import { ledger } from "../ledger";
import { poolHeld, poolStock, poolUnits } from "../pool";
import { rsStatus } from "../rs";
import type { Snapshot } from "../types";
import { act, byId, sum } from "../util";
import { inRange, type Range } from "./produksi";
import { wipByPo, WIP_STAGES } from "./wip";

export interface DashboardFilter extends Range { po?: string; produk?: string; varian?: string; warna?: string }

const ACTIVE_PO = ["Released", "In Progress", "Completed"];
/** Tahap yang digambar pada grafik harian (sama dengan sheet: tanpa QC). */
export const DAILY_SERIES = ["Buffing", "Basecoat", "Decal", "Topcoat", "Assembly", "Finished Goods"] as const;

export function dashboard(S: Snapshot, f: DashboardFilter, downtime: { day: string; minutes: number }[]) {
  const byAttr = !!(f.po || f.produk || f.varian || f.warna);
  const pos = S.pos.filter((po) => {
    const p = byId(S.products, po.productId);
    return (!f.po || po.id === f.po) && (!f.produk || p?.name === f.produk) &&
      (!f.varian || p?.variant === f.varian) && (!f.warna || p?.color === f.warna);
  });
  const ids = new Set(pos.map((p) => p.id));
  const mine = <T extends { status: "AKTIF" | "VOID"; poId: string }>(rows: T[]) => rows.filter((r) => act(r) && ids.has(r.poId));
  const prodAll = mine(S.prod), fgAll = mine(S.fg);
  const prod = prodAll.filter((r) => inRange(r.timestamp, f));
  const qc = mine(S.qc).filter((r) => inRange(r.timestamp, f));
  const ledgers = pos.map((po) => ledger(S, po.id));
  const pool = poolStock(S);

  const target = sum(pos.filter((p) => p.status !== "Cancelled" && p.status !== "Draft"), (p) => p.target);
  const fg = sum(fgAll.filter((r) => inRange(r.timestamp, f)), (r) => r.qtyFg);
  const checked = sum(prod, (r) => r.qtyInput) + sum(qc, (r) => r.qtyCheck);
  const good = sum(prod, (r) => r.qtyOk) + sum(qc, (r) => r.qtyPass);
  const rework = sum(prod, (r) => r.qtyRework) + sum(qc, (r) => r.qtyRework);
  const scrap = sum(prod, (r) => r.qtyScrap) + sum(qc, (r) => r.qtyScrap);
  /* Sisa rework/scrap tidak difilter, seperti LAPORAN_REWORK_SCRAP. */
  const unfinished = (kind: "Rework" | "Scrap") => sum(S.rs.filter((r) => act(r) && r.kind === kind), (r) => rsStatus(S, r).left);
  const reworkOpen = sum(ledgers, (l) => l.bal[P.REWORK] ?? 0);

  const kpi = {
    target, fg,
    /* Stok bersama belum atas nama PO, jadi hanya ikut bila tidak difilter per PO/produk. */
    wip: sum(ledgers, (l) => l.wip) + (byAttr ? 0 : poolUnits(pool) + poolHeld(S)),
    achievement: target ? fg / target : 0,
    quality: checked ? good / checked : 0,
    downtime: sum(downtime.filter((d) => (!f.from || d.day >= f.from) && (!f.to || d.day <= f.to)), (d) => d.minutes),
    rework, scrap,
    scrapUnhandled: unfinished("Scrap"),
    reworkUnfinished: unfinished("Rework"),
    reworkOpen,
    activePo: pos.filter((p) => ACTIVE_PO.includes(p.status)).length,
  };

  const output = STAGES.map(({ name, pid }) => {
    if (name === "QC 1" || name === "QC 2") {
      const rows = qc.filter((r) => r.stage === name);
      return { stage: name, input: sum(rows, (r) => r.qtyCheck), ok: sum(rows, (r) => r.qtyPass) };
    }
    const rows = prod.filter((r) => r.processId === pid);
    return { stage: name, input: sum(rows, (r) => r.qtyInput), ok: sum(rows, (r) => r.qtyOk) };
  });

  const poolWip: Record<string, number> = byAttr ? {} : {
    Buffing: pool.buf + poolHeld(S, "Buffing"), Basecoat: sum(Object.values(pool.cat), (v) => v) + poolHeld(S, "Basecoat"),
    Decal: sum(Object.values(pool.decal), (v) => v) + poolHeld(S, "Decal"),
  };
  const wip = [
    ...WIP_STAGES.map((s) => ({ stage: s.label as string, qty: sum(ledgers, (l) => l.bal[s.pid] ?? 0) + (poolWip[s.label] ?? 0) })),
    { stage: "Rework Open", qty: reworkOpen },
  ];

  /* 14 hari sampai tanggal "sampai", atau tanggal transaksi produksi/FG terakhir. */
  const last = f.to ?? [...S.prod.filter(act), ...S.fg.filter(act)].map((r) => jakartaDay(r.timestamp)).sort().at(-1);
  const daily = last
    ? Array.from({ length: 14 }, (_, i) => {
        const day = addDays(last, i - 13);
        const on = <T extends { timestamp: Date }>(rows: T[]) => rows.filter((r) => jakartaDay(r.timestamp) === day);
        const ofStage = (pid: string) => sum(on(prodAll).filter((r) => r.processId === pid), (r) => r.qtyOk);
        return {
          day,
          values: [ofStage(P.BUFFING), ofStage(P.BASECOAT), ofStage(P.DECAL), ofStage(P.TOPCOAT), ofStage(P.ASSEMBLY), sum(on(fgAll), (r) => r.qtyFg)],
        };
      })
    : [];

  const status = new Map(wipByPo(S).map((r) => [r.poId, r.status]));
  const orders = pos.filter((p) => ACTIVE_PO.includes(p.status)).map((po) => {
    const product = byId(S.products, po.productId);
    const done = sum(S.fg.filter((r) => act(r) && r.poId === po.id), (r) => r.qtyFg);
    return {
      id: po.id, product: product?.name ?? "", variant: product?.variant ?? "", color: product?.color ?? "",
      target: po.target, fg: done, achievement: po.target ? done / po.target : 0,
      wip: ledger(S, po.id).wip, status: po.status, wipStatus: status.get(po.id) ?? "",
    };
  });

  const errors = pos.flatMap((po, i) => ledgers[i]!.errors.map((e) => `${po.id}: ${e}`));
  return { kpi, output, wip, daily, orders, errors };
}

/** Realisasi vs target (tabel dan Kurva S). Tidak mengikuti filter dashboard, sama dengan sheet. */
export function realization(S: Snapshot, cap: Capacity, startDate: string, holidays: ReadonlySet<string>, today: string) {
  const rows: DayRow[] = dailyRows(S, cap, startDate, holidays, addDays(startDate, 119));
  const { need, stageCap } = demand(S, cap);
  const now = rows.findLast((r) => r.day <= today);
  const isToday = now?.day === today;
  const summary = STAGES.map(({ name }) => {
    const cumTarget = now?.cumTarget[name] ?? 0, cumActual = now?.cumActual[name] ?? 0;
    const dayTarget = (isToday && now?.target[name]) || 0, dayActual = (isToday && now?.actual[name]) || 0;
    return {
      stage: name, dayTarget, dayActual, cumTarget, cumActual,
      gap: cumActual - cumTarget, status: stageStatus(cumTarget, cumActual),
    };
  });
  const slowest = Math.min(...STAGES.map(({ name }) => stageCap[name]));
  let factor = 0;
  const curve = rows.map((r) => {
    factor += r.factor;
    return {
      day: r.day,
      totalTarget: Math.round(Math.min(need, factor * slowest)),
      target: r.cumTarget,
      actual: r.day <= today ? r.cumActual : null,
    };
  });
  return { summary, curve };
}
