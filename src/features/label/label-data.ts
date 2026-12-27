import { jakartaDateCode, type FgLabelData } from "@/domain/label";
import type { FgRow, Snapshot } from "@/domain/types";
import { act, byId, sum } from "@/domain/util";
import { stamp } from "@/features/laporan/format";

/** Satu lot FG lengkap untuk label/scan: data tampil + sisa stok. */
export interface FgDetail extends FgLabelData {
  /** Waktu lot (epoch ms) untuk urutan pembagian label. */
  atMs: number;
  shipped: number;
  remaining: number;
  state: string;
  active: boolean;
}

export function toFgDetail(S: Snapshot, f: FgRow): FgDetail {
  const product = byId(S.products, f.productId);
  const shipped = sum(S.ship.filter((s) => act(s) && s.fgId === f.id), (s) => s.qty);
  const remaining = act(f) ? f.qtyFg - shipped : 0;
  const state = !act(f)
    ? "VOID"
    : shipped === 0
      ? "Siap kirim"
      : remaining <= 0
        ? "Terkirim semua"
        : "Sebagian terkirim";
  return {
    fgId: f.id,
    label: f.label,
    productId: f.productId,
    productName: product?.name ?? f.label,
    variant: product?.variant ?? "",
    color: product?.color ?? "",
    size: product?.size ?? "",
    poId: f.poId,
    batchId: f.batchId,
    qtyFg: f.qtyFg,
    dateText: stamp(f.timestamp),
    dateCode: jakartaDateCode(f.timestamp),
    atMs: f.timestamp.getTime(),
    nextSeq: 1,
    refQcId: f.refQcId,
    note: f.note,
    shipped,
    remaining,
    state,
    active: act(f),
  };
}

export const fgDetails = (S: Snapshot): FgDetail[] =>
  [...S.fg].reverse().map((f) => toFgDetail(S, f));

/** Sampel lot untuk pratinjau editor template bila belum ada FG. */
export const SAMPLE_FG: FgDetail = {
  fgId: "FG-000001",
  label: "Helm RSV - STD - Hitam - M",
  productId: "G00022",
  productName: "Helm RSV",
  variant: "STD",
  color: "Hitam Glossy",
  size: "M",
  poId: "PO-2612-004",
  batchId: "B-2612",
  qtyFg: 25,
  dateText: "2026-12-24 10:00",
  dateCode: "20261224",
  atMs: 0,
  refQcId: "QC-000009",
  note: "Otomatis dari QC 2 Pass",
  shipped: 0,
  remaining: 25,
  state: "Siap kirim",
  active: true,
};
