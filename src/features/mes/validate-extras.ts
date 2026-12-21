import { DUP_WINDOW_MIN } from "@/domain/config";
import { ledgerDelta } from "@/domain/ledger";
import { poolStock } from "@/domain/pool";
import type { Check, Ctx, FgRow, Num, PoolRow, ShipRow, Snapshot } from "@/domain/types";
import { act, byId, isInt, num } from "@/domain/util";

/**
 * Validasi tambahan di luar `src/domain` (domain beku dari paritas Code.gs):
 * pengiriman FG dan entri stok bersama. Keduanya memakai mesin ledger/saldo
 * yang sama (`ledgerDelta`, `poolStock`) supaya konsisten dengan validasi
 * produksi/perpindahan/QC bawaan.
 */

/* ---------- Pengiriman Finished Goods ---------- */

export interface ShipInput {
  fgId: string;
  qty: Num;
  destination: string;
  docRef?: string;
  note?: string;
  operatorId: string;
}

export function candidateShip(d: ShipInput, fg: FgRow, ctx: Ctx): ShipRow {
  return {
    id: "(baru)",
    timestamp: ctx.now,
    fgId: fg.id,
    poId: fg.poId,
    productId: fg.productId,
    qty: num(d.qty),
    destination: String(d.destination).trim(),
    docRef: d.docRef || "",
    note: d.note || "",
    status: "AKTIF",
  };
}

export function validateShipment(
  d: ShipInput,
  S: Snapshot,
  ctx: Ctx,
): Check & { fg?: FgRow } {
  const errs: string[] = [];
  ([
    ["FG_ID", d.fgId],
    ["Tujuan", d.destination],
    ["Operator_ID", d.operatorId],
  ] as [string, string | undefined][]).forEach(([l, v]) => {
    if (!v) errs.push(`${l} wajib diisi.`);
  });
  if (!isInt(d.qty)) errs.push("Qty_Kirim harus bilangan bulat.");
  else if (num(d.qty) <= 0) errs.push("Qty_Kirim harus lebih dari 0.");

  const fg = d.fgId ? byId(S.fg, d.fgId) : null;
  if (d.fgId && (!fg || !act(fg))) {
    errs.push(`Lot Finished Goods ${d.fgId} tidak ditemukan atau sudah dibatalkan.`);
  }
  const op = d.operatorId ? byId(S.operators, d.operatorId) : null;
  if (d.operatorId && !op) errs.push(`Operator_ID tidak valid: ${d.operatorId}`);
  if (op && !op.active) errs.push(`Operator ${d.operatorId} tidak aktif.`);
  if (errs.length || !fg) return { ok: false, errors: errs };

  // Duplikat dalam 10 menit (klik ganda), pola yang sama dengan validate.ts.
  const now = ctx.now.getTime(), win = DUP_WINDOW_MIN * 60000;
  const dup = S.ship.find(
    (r) =>
      act(r) &&
      Math.abs(now - r.timestamp.getTime()) <= win &&
      r.fgId === d.fgId &&
      r.qty === num(d.qty) &&
      r.destination === String(d.destination).trim() &&
      r.docRef === (d.docRef || "") &&
      r.note === (d.note || ""),
  );
  if (dup) {
    return {
      ok: false,
      fg,
      errors: [
        `Pengiriman duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir. Ubah Dokumen/Tujuan bila memang pengiriman terpisah.`,
      ],
    };
  }

  const cand = candidateShip(d, fg, ctx);
  const delta = ledgerDelta(S, (C) => { C.ship.push(cand); }, fg.poId);
  return { ok: delta.errors.length === 0, errors: delta.errors, fg };
}

/* ---------- Stok bersama (pool) ---------- */

export interface PoolInput {
  stage: string;
  key?: string;
  baseCoat?: string;
  qtyInput: Num;
  qtyOk: Num;
  qtyScrap: Num;
  operatorId: string;
  note?: string;
}

export const POOL_STAGES = ["Buffing", "Basecoat", "Decal", "Topcoat"] as const;
export type PoolStageName = (typeof POOL_STAGES)[number];

export function candidatePool(d: PoolInput, ctx: Ctx): PoolRow {
  return {
    id: "(baru)",
    timestamp: ctx.now,
    stage: d.stage as PoolRow["stage"],
    key: d.key || "",
    baseCoat: d.baseCoat || "",
    qtyInput: num(d.qtyInput),
    qtyOk: num(d.qtyOk),
    qtyScrap: num(d.qtyScrap),
    note: d.note || "",
    operatorId: d.operatorId,
    status: "AKTIF",
  };
}

/**
 * Entri stok bersama: Buffing menghasilkan stok `buf`; Basecoat mengonsumsi
 * `buf` dan menghasilkan cat per `key`; Decal mengonsumsi cat per `baseCoat`
 * dan menghasilkan decal per `key`; Topcoat mengonsumsi decal per `key`.
 * Konsumsi tidak boleh melebihi saldo `poolStock` yang tersedia.
 */
export function validatePoolEntry(d: PoolInput, S: Snapshot, ctx: Ctx): Check {
  const errs: string[] = [];
  ([
    ["Tahap", d.stage],
    ["Operator_ID", d.operatorId],
  ] as [string, string | undefined][]).forEach(([l, v]) => {
    if (!v) errs.push(`${l} wajib diisi.`);
  });
  if (d.stage && !(POOL_STAGES as readonly string[]).includes(d.stage)) {
    errs.push('Tahap harus "Buffing", "Basecoat", "Decal", atau "Topcoat".');
  }
  ([
    ["Qty_Input", d.qtyInput],
    ["Qty_OK", d.qtyOk],
    ["Qty_Scrap", d.qtyScrap],
  ] as [string, Num][]).forEach(([l, v]) => {
    if (!isInt(v)) errs.push(`${l} harus bilangan bulat.`);
    else if (num(v) < 0) errs.push(`${l} tidak boleh negatif.`);
  });
  if (errs.length) return { ok: false, errors: errs };

  if (num(d.qtyInput) <= 0) errs.push("Qty_Input harus lebih dari 0.");
  const outSum = num(d.qtyOk) + num(d.qtyScrap);
  if (num(d.qtyInput) !== outSum) {
    errs.push(`Qty_Input (${d.qtyInput}) harus sama dengan total OK+Scrap (${outSum}).`);
  }
  if (d.stage === "Basecoat" && !d.key) errs.push("Cat dasar (key) wajib diisi untuk tahap Basecoat.");
  if (d.stage === "Decal" && !d.baseCoat) errs.push("Cat dasar wajib diisi untuk tahap Decal.");
  if (d.stage === "Decal" && !d.key) errs.push("Kelompok decal (key) wajib diisi untuk tahap Decal.");
  if (d.stage === "Topcoat" && !d.key) errs.push("Kelompok decal (key) wajib diisi untuk tahap Topcoat.");

  const op = byId(S.operators, d.operatorId);
  if (!op) errs.push(`Operator_ID tidak valid: ${d.operatorId}`);
  else if (!op.active) errs.push(`Operator ${d.operatorId} tidak aktif.`);
  if (errs.length) return { ok: false, errors: errs };

  const st = poolStock(S.pool);
  const need = num(d.qtyInput);
  if (d.stage === "Basecoat" && need > st.buf) {
    errs.push(`Qty_Input (${need}) melebihi stok Buffing yang tersedia (${st.buf}).`);
  } else if (d.stage === "Decal") {
    const avail = st.cat[d.baseCoat!] || 0;
    if (need > avail) {
      errs.push(`Qty_Input (${need}) melebihi stok cat "${d.baseCoat}" yang tersedia (${avail}).`);
    }
  } else if (d.stage === "Topcoat") {
    const avail = st.decal[d.key!] || 0;
    if (need > avail) {
      errs.push(`Qty_Input (${need}) melebihi stok decal "${d.key}" yang tersedia (${avail}).`);
    }
  }
  void ctx;
  return { ok: errs.length === 0, errors: errs };
}
