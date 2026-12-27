import "server-only";

import { GROUP_SIZE, NEXT, P, PO_OPEN, QC_PROC } from "@/domain/config";
import { diffDays, jakartaDay } from "@/domain/jadwal/tanggal";
import { STAGES, dailyRows, stageStatus } from "@/domain/jadwal/realisasi";
import { ledger } from "@/domain/ledger";
import { cardLots, isCard, isPoolCard, rejectPid } from "@/domain/rework";
import { colorLabel, labelAt } from "@/domain/rs";
import type { StageTarget } from "@/domain/stage";
import type { RsRow, Snapshot } from "@/domain/types";
import { act, byId } from "@/domain/util";
import { stamp } from "@/features/laporan/format";
import type { Planning } from "@/features/laporan/queries";
import { db } from "@/lib/db";
import { loadSnapshot } from "./snapshot";

/**
 * Data baca untuk halaman MES: snapshot penuh dimuat sekali per render
 * lalu dihitung dengan mesin domain yang sama (ledger, kandidat sisa).
 */

export const loadSnapshotDb = () => loadSnapshot(db);

export interface PoOption {
  id: string;
  batchId: string;
  productId: string;
  productLabel: string;
  target: number;
  status: string;
}

export const poOptions = (S: Snapshot): PoOption[] =>
  S.pos.map((po) => ({
    id: po.id,
    batchId: po.batchId,
    productId: po.productId,
    productLabel: colorLabel(S, po.productId),
    target: po.target,
    status: po.status,
  }));

export const openPoOptions = (S: Snapshot): PoOption[] =>
  poOptions(S).filter((po) => (PO_OPEN as readonly string[]).includes(po.status));

export const processName = (S: Snapshot, id: string): string =>
  byId(S.processes, id)?.name ?? id;

/* ---------- Kandidat perpindahan (sisa kapasitas per referensi) ---------- */

export interface MovementCandidate {
  refId: string;
  type: "NORMAL" | "REWORK" | "RETURN";
  fromProcess: string;
  toProcess: string;
  productId: string;
  remaining: number;
  cap: number;
  label: string;
}

export function movementCandidates(S: Snapshot, poId: string): MovementCandidate[] {
  const L = ledger(S, poId);
  const out: MovementCandidate[] = [];
  const pn = (id: string) => processName(S, id);
  // Rework berkartu dikerjakan lewat antrean rework, bukan perpindahan.
  const carded = new Set(S.rs.filter((r) => act(r) && isCard(r)).map((r) => r.refId));
  const push = (
    c: Omit<MovementCandidate, "remaining"> & { used: number },
  ) => {
    const remaining = c.cap - c.used;
    if (remaining > 0) out.push({ ...c, remaining });
  };

  for (const r of S.prod.filter((x) => act(x) && x.poId === poId)) {
    const next = NEXT[r.processId];
    if (next) {
      push({
        refId: r.id, type: "NORMAL", fromProcess: r.processId, toProcess: next,
        productId: r.productId, cap: Number(r.qtyOk), used: L.used[`${r.id}|NORMAL`] || 0,
        label: `${r.id} • ${pn(r.processId)} OK ${r.qtyOk} • sisa ${r.qtyOk - (L.used[`${r.id}|NORMAL`] || 0)}`,
      });
    }
    if (Number(r.qtyRework) > 0 && !carded.has(r.id)) {
      push({
        refId: r.id, type: "REWORK", fromProcess: r.processId, toProcess: P.REWORK,
        productId: r.productId, cap: Number(r.qtyRework), used: L.used[`${r.id}|REWORK`] || 0,
        label: `${r.id} • ${pn(r.processId)} Rework ${r.qtyRework} • sisa ${r.qtyRework - (L.used[`${r.id}|REWORK`] || 0)}`,
      });
    }
  }
  for (const q of S.qc.filter((x) => act(x) && x.poId === poId)) {
    if (q.stage === "QC 1") {
      push({
        refId: q.id, type: "NORMAL", fromProcess: QC_PROC[q.stage]!, toProcess: P.ASSEMBLY,
        productId: q.productId, cap: Number(q.qtyPass), used: L.used[`${q.id}|NORMAL`] || 0,
        label: `${q.id} • QC 1 Pass ${q.qtyPass} • sisa ${q.qtyPass - (L.used[`${q.id}|NORMAL`] || 0)}`,
      });
    }
    if (Number(q.qtyRework) > 0 && !carded.has(q.id)) {
      push({
        refId: q.id, type: "REWORK", fromProcess: QC_PROC[q.stage]!, toProcess: P.REWORK,
        productId: q.productId, cap: Number(q.qtyRework), used: L.used[`${q.id}|REWORK`] || 0,
        label: `${q.id} • ${q.stage} Rework ${q.qtyRework} • sisa ${q.qtyRework - (L.used[`${q.id}|REWORK`] || 0)}`,
      });
    }
  }
  for (const m of S.mov.filter((x) => act(x) && x.poId === poId && x.type === "REWORK")) {
    push({
      refId: m.id, type: "RETURN", fromProcess: m.toProcess, toProcess: P.QC1,
      productId: m.productId, cap: Number(m.qty), used: L.used[`${m.id}|RETURN`] || 0,
      label: `${m.id} • REWORK ${pn(m.fromProcess)} → ${pn(m.toProcess)} • ${m.qty} • sisa ${m.qty - (L.used[`${m.id}|RETURN`] || 0)}`,
    });
  }
  return out;
}

/* ---------- Kandidat QC (sisa yang belum diperiksa) ---------- */

export interface QcCandidate {
  refId: string;
  productId: string;
  remaining: number;
  cap: number;
  label: string;
}

export function qcCandidates(S: Snapshot, poId: string, stage: "QC 1" | "QC 2"): QcCandidate[] {
  const L = ledger(S, poId);
  const src = stage === "QC 1" ? P.TOPCOAT : P.ASSEMBLY;
  const out: QcCandidate[] = [];
  for (const r of S.prod.filter((x) => act(x) && x.poId === poId && x.processId === src)) {
    const used = L.chkRef[`${stage}|${r.id}`] || 0;
    // Seperti getQcOptions di Sheets: Topcoat baru menunggu QC 1 setelah dipindahkan; Assembly langsung menunggu QC 2.
    const cap = stage === "QC 1" ? (L.used[`${r.id}|NORMAL`] || 0) : Number(r.qtyOk);
    const remaining = cap - used;
    if (remaining > 0) {
      out.push({
        refId: r.id, productId: r.productId, remaining, cap,
        label: `${r.id} • ${processName(S, r.processId)} ${cap} • sisa ${remaining}`,
      });
    }
  }
  if (stage === "QC 1") {
    for (const m of S.mov.filter(
      (x) => act(x) && x.poId === poId && x.type === "RETURN" && x.toProcess === P.QC1,
    )) {
      const used = L.chkRef[`QC 1|${m.id}`] || 0;
      const remaining = Number(m.qty) - used;
      if (remaining > 0) {
        out.push({
          refId: m.id, productId: m.productId, remaining, cap: Number(m.qty),
          label: `${m.id} • RETURN dari Rework • ${m.qty} • sisa ${remaining}`,
        });
      }
    }
  }
  return out;
}

export interface QcQueueItem {
  poId: string;
  batchId: string;
  productId: string;
  stage: "QC 1" | "QC 2";
  refId: string;
  remaining: number;
  label: string;
}

/** Sama dengan getQcQueue di Sheets: semua barang yang menunggu QC dari PO terbuka, QC 1 lebih dulu. */
export function qcQueue(S: Snapshot): QcQueueItem[] {
  return (["QC 1", "QC 2"] as const).flatMap((stage) =>
    openPoOptions(S).flatMap((po) =>
      qcCandidates(S, po.id, stage).map((c) => ({
        poId: po.id, batchId: po.batchId, productId: c.productId, stage, refId: c.refId, remaining: c.remaining,
        label: `${stage} | ${labelAt(S, c.productId, stage)} | menunggu ${c.remaining} unit | ${po.id} (${stamp([...S.prod, ...S.mov].find((r) => r.id === c.refId)!.timestamp).slice(5)})`,
      })),
    ),
  );
}

const MOVE_ORDER = { REWORK: 0, RETURN: 1, NORMAL: 2 };

export interface MovementQueueItem extends MovementCandidate {
  poId: string;
  batchId: string;
}

/** Sama dengan getMovementQueue di Sheets: semua perpindahan yang belum dicatat dari PO terbuka. */
export function movementQueue(S: Snapshot): MovementQueueItem[] {
  const pn = (id: string) => processName(S, id);
  return openPoOptions(S)
    .flatMap((po) =>
      movementCandidates(S, po.id).map((c) => {
        const source = [...S.prod, ...S.qc, ...S.mov].find((r) => r.id === c.refId)!;
        const move = c.type === "NORMAL" ? `Lanjut: ${pn(c.fromProcess)} → ${pn(c.toProcess)}`
          : c.type === "REWORK" ? `Ke Rework: dari ${pn(c.fromProcess)}`
          : "Kembali ke QC 1: selesai di-rework";
        return {
          ...c, poId: po.id, batchId: po.batchId,
          label: `${move} | ${labelAt(S, c.productId, c.fromProcess)} | sisa ${c.remaining} unit | ${po.id} (${stamp(source.timestamp).slice(5)})`,
        };
      }),
    )
    .sort((a, b) => MOVE_ORDER[a.type] - MOVE_ORDER[b.type]);
}

/* ---------- Antrean rework per divisi ---------- */

export interface ReworkQueueItem {
  cardId: string;
  round: number;
  qty: number;
  poId: string;
  productId: string;
  origin: string;
  rejectStage: string;
  causeProc: string;
  firstAt: Date;
  ageDays: number;
  /** Kartu dari pemeriksaan stok bersama (belum atas nama PO). */
  pool: boolean;
  /** Kartu stok bersama yang sedang di divisi pemeriksa: diperiksa ulang, bukan dikerjakan. */
  inspection: boolean;
  /** Pilihan ukuran; hanya diisi untuk Assembly. */
  sizes: string[];
}

/** Asal kartu stok bersama: cat dasar bila sudah ada, selain itu divisi pembuatnya. */
export function poolOrigin(S: Snapshot, card: RsRow): string {
  const c = S.checks.find((x) => x.id === card.refId);
  return `Stok bersama · ${c?.baseCoat ? `cat dasar ${c.baseCoat}` : (c?.stage ?? card.stage)}`;
}

/** Kartu rework yang sedang berada di divisi `proc`, yang paling lama ditolak lebih dulu. */
export function reworkQueue(S: Snapshot, proc: string, now: Date): ReworkQueueItem[] {
  const sizesOf = (productId: string) => {
    const p = byId(S.products, productId);
    return S.products
      .filter((x) => x.active && x.size !== GROUP_SIZE && p && x.name === p.name && x.variant === p.variant && x.color === p.color)
      .map((x) => x.size);
  };
  return S.rs
    .filter((r) => act(r) && isCard(r))
    .flatMap((card) =>
      cardLots(S, card)
        .filter((l) => l.proc === proc)
        .map((l) => ({
          cardId: card.id, round: l.round, qty: l.qty, poId: card.poId, productId: card.productId,
          pool: isPoolCard(card), inspection: isPoolCard(card) && proc === rejectPid(card.stage),
          origin: isPoolCard(card) ? poolOrigin(S, card) : `${card.poId} · ${colorLabel(S, card.productId)}`,
          rejectStage: card.stage, causeProc: card.causeProc!, firstAt: card.timestamp,
          ageDays: Math.max(0, diffDays(jakartaDay(now), jakartaDay(card.timestamp))),
          sizes: proc === P.ASSEMBLY ? sizesOf(card.productId) : [],
        })),
    )
    .sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime() || a.cardId.localeCompare(b.cardId));
}

/* ---------- Lot FG & sisa pengiriman ---------- */

export interface FgLot {
  id: string;
  label: string;
  poId: string;
  productId: string;
  qtyFg: number;
  shipped: number;
  remaining: number;
}

export function fgLots(S: Snapshot): FgLot[] {
  const shipped = new Map<string, number>();
  for (const s of S.ship.filter(act)) {
    shipped.set(s.fgId, (shipped.get(s.fgId) || 0) + Number(s.qty));
  }
  return S.fg
    .filter(act)
    .map((f) => {
      const sh = shipped.get(f.id) || 0;
      return {
        id: f.id, label: f.label, poId: f.poId, productId: f.productId,
        qtyFg: Number(f.qtyFg), shipped: sh, remaining: Number(f.qtyFg) - sh,
      };
    })
    .filter((l) => l.remaining > 0)
    .sort((a, b) => b.id.localeCompare(a.id));
}

/* ---------- Target tahap untuk input per tahap ---------- */

/** Target dan realisasi tahap `proc` pada tanggal laporan terakhir (hari ini / tanggal simulasi). */
export function stageTarget(p: Planning, proc: string): StageTarget | undefined {
  const stage = STAGES.find((s) => s.pid === proc);
  if (!stage) return undefined;
  const row = dailyRows(p.S, p.capacity, p.settings.startDate, p.holidays, p.today).at(-1);
  const name = stage.name;
  const cumTarget = row?.cumTarget[name] ?? 0;
  const cumActual = row?.cumActual[name] ?? 0;
  return {
    day: p.today,
    daily: row?.target[name] ?? 0,
    dailyActual: row?.actual[name] ?? 0,
    cumTarget,
    cumActual,
    status: stageStatus(cumTarget, cumActual),
  };
}

/* ---------- Data referensi langsung dari DB ---------- */

export type ReasonKindValue = "REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING";

export async function reasonsByKind(): Promise<Record<ReasonKindValue, string[]>> {
  const rows = await db.reasonOption.findMany({
    where: { active: true },
    orderBy: { label: "asc" },
  });
  const out: Record<ReasonKindValue, string[]> = {
    REWORK_REASON: [], REWORK_HANDLING: [], SCRAP_REASON: [], SCRAP_HANDLING: [],
  };
  for (const r of rows) out[r.kind as ReasonKindValue].push(r.label);
  return out;
}

export interface ColorOption {
  productName: string;
  variant: string;
  color: string;
  baseCoat: string;
  decalGroup: string;
}

export async function colorsList(): Promise<ColorOption[]> {
  const rows = await db.color.findMany({ orderBy: { productName: "asc" } });
  return rows.map((r) => ({
    productName: r.productName, variant: r.variant, color: r.color,
    baseCoat: r.baseCoat, decalGroup: r.decalGroup,
  }));
}
